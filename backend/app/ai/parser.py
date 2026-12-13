"""Turns free text ("finish my assignment, gym for an hour, meeting at four") into structured items.

Two implementations behind one function:
- Claude (structured output) when ANTHROPIC_API_KEY is set,
- a deterministic rule-based parser otherwise, or when the model call fails.
The parse result is only a *proposal*; nothing is saved until the user approves it.
"""
import logging
import re

from pydantic import BaseModel, Field

from app.core.config import get_settings

log = logging.getLogger("deskos.ai")


class ParsedItem(BaseModel):
    title: str = Field(description="Short imperative task title, e.g. 'Finish assignment'")
    duration_min: int = Field(description="Estimated minutes. Use the stated duration, else a sensible estimate.")
    priority: int = Field(description="1 high, 2 normal, 3 low")
    fixed_time: str | None = Field(description="HH:MM 24h if the user gave a start time, else null")
    deadline: str | None = Field(description="HH:MM 24h if the user said 'by <time>', else null")


class ParsedPlan(BaseModel):
    items: list[ParsedItem]


# --- rule-based ---------------------------------------------------------------
_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
          "ten": 10, "eleven": 11, "twelve": 12, "an": 1, "a": 1, "half an": 0.5, "half": 0.5}
_NUM = r"(\d+(?:\.\d+)?|half an|an|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)"
_DUR = re.compile(rf"\bfor\s+(?:about\s+)?{_NUM}\s*(hours?|hrs?|h|minutes?|mins?|m)\b", re.I)
_DUR_BARE = re.compile(rf"\b{_NUM}\s*(hours?|hrs?|minutes?|mins?)\b", re.I)
_TIME = r"(\d{1,2}(?::\d{2})?|noon|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(am|pm|a\.m\.|p\.m\.)?"
_AT = re.compile(rf"\bat\s+{_TIME}(?:\s*o'?clock)?", re.I)
_BY = re.compile(rf"\b(?:by|before)\s+{_TIME}", re.I)
_LEAD = re.compile(r"^(?:and\s+|then\s+|also\s+)*(?:i\s+(?:have|need|got|want)\s+to|i\s+must|i\s+should|"
                   r"i'?ll|i\s+will|i'?m\s+going\s+to|need\s+to|have\s+to|gotta|to)\s+", re.I)
_URGENT = re.compile(r"\b(urgent|asap|important|critical|must)\b", re.I)
_LOW = re.compile(r"\b(maybe|if (?:i have|there's) time|optional|low priority)\b", re.I)
_FIXED_HINT = re.compile(r"\b(meeting|call|class|lecture|appointment|interview|standup|sync)\b", re.I)


def _num(s: str) -> float:
    s = s.lower()
    return float(_WORDS[s]) if s in _WORDS else float(s)


def _minutes(m: re.Match) -> int:
    n, unit = _num(m.group(1)), m.group(2).lower()
    return max(5, round(n * 60 if unit.startswith("h") else n))


def _clock(m: re.Match) -> str:
    raw, suffix = m.group(1).lower(), (m.group(2) or "").replace(".", "").lower()
    if raw == "noon":
        return "12:00"
    h, _, mm = raw.partition(":")
    hour = int(_num(h)) if not h.isdigit() else int(h)
    minute = int(mm) if mm else 0
    if suffix == "pm" and hour < 12:
        hour += 12
    elif suffix == "am" and hour == 12:
        hour = 0
    elif not suffix and 1 <= hour <= 7:
        hour += 12  # "meeting at four" means 16:00 for a daytime planner
    return f"{hour % 24:02d}:{minute:02d}"


def _clean(text: str) -> str:
    text = _LEAD.sub("", text.strip(" .,;"))
    text = re.sub(r"\s+", " ", text).strip(" .,;")
    return text[:1].upper() + text[1:]


def rule_parse(text: str) -> list[ParsedItem]:
    chunks = re.split(r"[.;\n]|,\s*(?:and\s+)?|\s+and\s+(?=(?:then\s+)?(?:i\s|attend|go|do|work|finish|prepare|call|"
                      r"meet|write|read|study|cook|clean|review|send|buy|pick|have|take|start|submit|reply)\b)|"
                      r"\s+then\s+", text, flags=re.I)
    items = []
    for raw in (c for c in chunks if c and c.strip(" ,.")):
        dur = _DUR.search(raw) or _DUR_BARE.search(raw)
        at, by = _AT.search(raw), _BY.search(raw)
        title = raw
        for m in (dur, at, by):
            if m:
                title = title.replace(m.group(0), " ")
        title = _clean(re.sub(r"\b(urgent|asap|first|today|this morning|this afternoon|tonight)\b", "", title,
                              flags=re.I))
        if len(title) < 2:
            continue
        fixed = _clock(at) if at else None
        default = 60 if (fixed or _FIXED_HINT.search(raw)) else 45
        items.append(ParsedItem(
            title=title, duration_min=_minutes(dur) if dur else default,
            priority=1 if _URGENT.search(raw) else 3 if _LOW.search(raw) else 2,
            fixed_time=fixed, deadline=_clock(by) if by else None,
        ))
    return items


# --- Claude -------------------------------------------------------------------
SYSTEM = (
    "You convert a person's spoken or typed plan for their day into a list of discrete items. "
    "Use only what they said: don't add tasks, don't invent times. Titles are short imperatives. "
    "fixed_time is only for things that start at a stated time (meetings, classes, calls). "
    "deadline is only for 'by/before <time>'. Interpret bare hours like 'at four' as daytime (16:00). "
    "If no duration is stated, estimate a realistic one."
)


def claude_parse(text: str) -> list[ParsedItem]:
    import anthropic

    s = get_settings()
    client = anthropic.Anthropic(api_key=s.anthropic_api_key, timeout=30.0, max_retries=1)
    response = client.messages.parse(
        model=s.ai_model,
        max_tokens=4000,
        system=SYSTEM,
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": text}],
        output_format=ParsedPlan,
    )
    if response.stop_reason == "refusal" or response.parsed_output is None:
        raise ValueError(f"model returned no plan (stop_reason={response.stop_reason})")
    return response.parsed_output.items


def parse(text: str) -> tuple[list[ParsedItem], str, str | None]:
    """Returns (items, source, error). source is 'ai' or 'rules'."""
    if get_settings().anthropic_api_key:
        try:
            return claude_parse(text), "ai", None
        except Exception as e:  # any model/network failure degrades to rules, never to an error page
            log.warning("AI parse failed, using rules: %s", e)
            return rule_parse(text), "rules", "AI unavailable, used basic parsing"
    return rule_parse(text), "rules", None


if __name__ == "__main__":
    got = rule_parse("I have to finish my assignment, prepare for the interview, work out for an hour "
                     "and attend my meeting at four.")
    for g in got:
        print(g)
    assert [g.title for g in got] == ["Finish my assignment", "Prepare for the interview", "Work out",
                                      "Attend my meeting"], got
    assert got[2].duration_min == 60 and got[3].fixed_time == "16:00"

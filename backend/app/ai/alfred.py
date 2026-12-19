"""Alfred: plans today from the user's routine spreadsheet.

1. read_xlsx: every tab of an .xlsx as rows of cell text (stdlib zip + XML, no extra dependency).
2. routine_for: today's blocks from any tab laid out as time rows × day columns.
3. advise: Claude adjusts those blocks around today's calendar, using the other tabs (targets, notes) as
   context, and explains itself in a line. Without an API key, or if the call fails, the routine is kept
   as-is and a rule-based note lists the clashes.
The result is only a proposal: it goes through the normal propose → approve flow.
"""
import io
import logging
import re
import zipfile
import xml.etree.ElementTree as ET  # expat resolves no external entities and caps entity expansion
from dataclasses import dataclass

from pydantic import BaseModel, Field

from app.ai.parser import ParsedItem
from app.core.config import get_settings

log = logging.getLogger("deskos.alfred")

_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
       "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
_T = "{%s}t" % _NS["m"]
MAX_MEMBER = 20 * 1024 * 1024
MAX_TOTAL = 60 * 1024 * 1024
MAX_TABS, MAX_ROWS, MAX_COLS = 30, 500, 40
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


class BadWorkbook(ValueError):
    pass


def _col(ref: str) -> int:
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_xlsx(data: bytes) -> list[dict]:
    """[{name, rows: [[cell text, ...]]}] for every tab. Raises BadWorkbook on anything that isn't a sane xlsx.

    ponytail: values only, no formatting. Date cells come through as Excel serial numbers (46391), which
    is fine for the schedule grids; parse number formats if a tab ever needs real dates.
    """
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        infos = z.infolist()
        if any(i.file_size > MAX_MEMBER for i in infos) or sum(i.file_size for i in infos) > MAX_TOTAL:
            raise BadWorkbook("Spreadsheet is too large once unpacked")
        names = set(z.namelist())
        shared = []
        if "xl/sharedStrings.xml" in names:
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", _NS):
                shared.append("".join(t.text or "" for t in si.iter(_T)))
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
        tabs = []
        for sheet in wb.find("m:sheets", _NS)[:MAX_TABS]:
            target = rels.get(sheet.get("{%s}id" % _NS["r"]), "").lstrip("/")
            target = target if target.startswith("xl/") else "xl/" + target
            if target not in names:
                continue
            rows = []
            for row in ET.fromstring(z.read(target)).iter("{%s}row" % _NS["m"]):
                cells: dict[int, str] = {}
                for c in row.findall("m:c", _NS):
                    idx = _col(c.get("r", "A1")) if c.get("r") else len(cells)
                    if idx >= MAX_COLS:
                        continue
                    v, inline = c.find("m:v", _NS), c.find("m:is", _NS)
                    if c.get("t") == "s" and v is not None:
                        text = shared[int(v.text)]
                    elif inline is not None:
                        text = "".join(t.text or "" for t in inline.iter(_T))
                    else:
                        text = v.text if v is not None and v.text else ""
                    if text.strip():
                        cells[idx] = text.strip()
                if cells:
                    rows.append([cells.get(i, "") for i in range(max(cells) + 1)])
                if len(rows) >= MAX_ROWS:
                    break
            tabs.append({"name": sheet.get("name", "Sheet")[:100], "rows": rows})
    except BadWorkbook:
        raise
    except (zipfile.BadZipFile, KeyError, ET.ParseError, ValueError, IndexError, AttributeError, TypeError) as e:
        raise BadWorkbook("That doesn't look like an .xlsx spreadsheet") from e
    if not tabs:
        raise BadWorkbook("The spreadsheet has no readable tabs")
    return tabs


# --- today's routine from time × day grids -------------------------------------
_RANGE = re.compile(r"(\d{1,2}):(\d{2})\s*(?:[–—-]|to)\s*(\d{1,2}):(\d{2})")
_ONWARDS = re.compile(r"(\d{1,2}):(\d{2})\s*(?:onwards|on|\+|$)", re.I)
_SLACK = re.compile(r"^free\b", re.I)
ONWARDS_MIN = 30  # "22:30 onwards" has no end; give it a short block


def _day_of(cell: str) -> int | None:
    c = cell.strip().lower()
    return DAYS.index(c[:3]) if c.isalpha() and 3 <= len(c) <= 9 and c[:3] in DAYS else None


def _span(cell: str) -> tuple[str, int] | None:
    if m := _RANGE.search(cell):
        h1, m1, h2, m2 = (int(x) for x in m.groups())
        start, end = h1 * 60 + m1, h2 * 60 + m2
        if end <= start:
            end += 24 * 60
        return f"{h1:02d}:{m1:02d}", end - start
    if m := _ONWARDS.match(cell.strip()):
        return f"{int(m.group(1)):02d}:{m.group(2)}", ONWARDS_MIN
    return None


@dataclass
class Block:
    start: str  # HH:MM local
    minutes: int
    title: str
    tab: str


def routine_for(tabs: list[dict], weekday: int) -> list[Block]:
    """Blocks for one weekday (0 = Monday) from every tab with a header row naming days.

    A tab qualifies when some row has day names (Mon / Tuesday / Sat…) as column headers and the rows
    below start with a time range ("06:15 – 07:15" or "22:30 onwards"). Cells starting with "Free" are
    slack, left out so they show up as free time.
    """
    blocks = []
    for tab in tabs:
        rows = tab["rows"]
        for i, header in enumerate(rows):
            cols = [j for j, c in enumerate(header) if j > 0 and _day_of(c) == weekday]
            if not cols:
                continue
            for row in rows[i + 1:]:
                span = _span(row[0]) if row else None
                if not span:
                    continue
                for j in cols:
                    text = row[j] if j < len(row) else ""
                    if text and not _SLACK.match(text):
                        blocks.append(Block(span[0], span[1], text[:300], tab["name"]))
            break  # one header row per tab
    return sorted(blocks, key=lambda b: b.start)


def as_items(blocks: list[Block]) -> list[ParsedItem]:
    return [ParsedItem(title=b.title, duration_min=b.minutes, priority=2, fixed_time=b.start, deadline=None)
            for b in blocks]


# --- the advice ----------------------------------------------------------------
def to_min(s: str) -> int:
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def clashes(items: list[ParsedItem], events: list[tuple[str, str, str]]) -> list[tuple[str, str]]:
    """(item, event) pairs that overlap. events are (title, HH:MM start, HH:MM end), local."""
    out = []
    for it in items:
        if not it.fixed_time:
            continue
        s = to_min(it.fixed_time)
        e = s + it.duration_min
        for title, es, ee in events:
            if to_min(es) < e and s < (to_min(ee) if to_min(ee) > to_min(es) else 24 * 60):
                out.append((it.title, title))
    return out


def rule_note(day_name: str, items: list[ParsedItem], events: list[tuple[str, str, str]]) -> str:
    if not items:
        return f"Nothing in your routine for {day_name}. The day is yours."
    hits = clashes(items, events)
    head = f"{day_name}: {len(items)} blocks from your routine."
    if not hits:
        return head + " Nothing on the calendar gets in the way."
    first = "; ".join(f"“{a}” runs into “{b}”" for a, b in hits[:3])
    more = f" (and {len(hits) - 3} more)" if len(hits) > 3 else ""
    return f"{head} {first}{more}. You may wish to move something before approving."


class AlfredPlan(BaseModel):
    items: list[ParsedItem]
    note: str = Field(description="One or two sentences to the user about what you changed and why, or that "
                                  "nothing needed changing.")


SYSTEM = (
    "You are Alfred, a discreet, capable personal assistant planning one day for the person you look after. "
    "You get today's blocks from their own routine spreadsheet, the events already on their calendar today, "
    "and the rest of their spreadsheet (weekly hour targets, notes and rules they wrote for themselves). "
    "Return today's plan as items. Keep the routine as written unless something actually needs to move: a "
    "calendar event overlapping a block, or a block that has already passed. When you move or shorten a "
    "block, follow their own notes about where slack lives (for example a free evening meant for catch-up) "
    "and protect their sleep and rest. Never invent new activities, never drop something without saying so, "
    "and don't include the calendar events themselves as items. fixed_time is HH:MM 24h local; every routine "
    "block keeps a fixed_time. The note speaks to them directly, in a calm, dry, courteous voice: one or two "
    "short sentences on what you changed and why. No honorifics, no exclamation marks, no flattery."
)


def _context(tabs: list[dict], limit: int = 20000) -> str:
    out = []
    for t in tabs:
        out.append(f"## Tab: {t['name']}")
        out.extend(" | ".join(c for c in r if c) for r in t["rows"])
    return "\n".join(out)[:limit]


def claude_advise(day_label: str, now_hm: str, items: list[ParsedItem], events: list[tuple[str, str, str]],
                  tabs: list[dict]) -> AlfredPlan:
    import anthropic

    s = get_settings()
    client = anthropic.Anthropic(api_key=s.anthropic_api_key, timeout=60.0, max_retries=1)
    blocks = "\n".join(f"- {i.fixed_time} for {i.duration_min} min: {i.title}" for i in items) or "(none)"
    cal = "\n".join(f"- {a}–{b}: {t}" for t, a, b in events) or "(nothing)"
    prompt = (f"Today is {day_label}; it is now {now_hm}.\n\nToday's routine blocks:\n{blocks}\n\n"
              f"Already on the calendar today:\n{cal}\n\nTheir whole spreadsheet, for context:\n{_context(tabs)}")
    response = client.messages.parse(
        model=s.ai_model,
        max_tokens=8000,
        system=SYSTEM,
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": prompt}],
        output_format=AlfredPlan,
    )
    if response.stop_reason == "refusal" or response.parsed_output is None:
        raise ValueError(f"model returned no plan (stop_reason={response.stop_reason})")
    return response.parsed_output


def advise(day_label: str, now_hm: str, items: list[ParsedItem], events: list[tuple[str, str, str]],
           tabs: list[dict]) -> tuple[list[ParsedItem], str, str, str | None]:
    """Returns (items, note, source, warning). source is 'ai' or 'rules'."""
    note = rule_note(day_label, items, events)
    if not get_settings().anthropic_api_key or not items:
        return items, note, "rules", None
    try:
        plan = claude_advise(day_label, now_hm, items, events, tabs)
        return plan.items, plan.note, "ai", None
    except Exception as e:  # any model/network failure keeps the routine as written
        log.warning("Alfred advice failed, keeping routine: %s", e)
        return items, note, "rules", "AI unavailable, showing your routine as written"


if __name__ == "__main__":
    tabs = [{"name": "Weekdays", "rows": [
        ["Weekdays (Mon–Fri)"], ["Time", "Mon", "Tue"],
        ["06:00 – 06:15", "Wake up", "Wake up"], ["20:30 – 22:00", "Toasty Media", "Patent work"],
        ["22:00 – 22:30", "Wind down", "Free"], ["22:30 onwards", "Lights out", "Lights out"]]},
        {"name": "Weekend", "rows": [["Time", "Saturday"], ["08:00 – 09:30", "Long workout"]]}]
    tue = routine_for(tabs, 1)
    assert [(b.start, b.minutes, b.title) for b in tue] == [
        ("06:00", 15, "Wake up"), ("20:30", 90, "Patent work"), ("22:30", 30, "Lights out")], tue
    assert [b.title for b in routine_for(tabs, 5)] == ["Long workout"]
    assert routine_for(tabs, 6) == []
    assert clashes(as_items(tue), [("Client call", "21:00", "21:30")]) == [("Patent work", "Client call")]
    print("ok")

"""Free-time arithmetic and the schedule proposer. Pure functions: no DB, no network."""
from dataclasses import dataclass
from datetime import datetime, timedelta

Interval = tuple[datetime, datetime]


def merge(busy: list[Interval]) -> list[Interval]:
    out: list[Interval] = []
    for s, e in sorted(busy):
        if out and s <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], e))
        else:
            out.append((s, e))
    return out


def free_slots(busy: list[Interval], start: datetime, end: datetime, min_minutes: int = 15) -> list[Interval]:
    slots, cursor = [], start
    for s, e in merge(busy):
        if e <= cursor:
            continue
        if s >= end:
            break
        if s > cursor:
            slots.append((cursor, min(s, end)))
        cursor = max(cursor, e)
    if cursor < end:
        slots.append((cursor, end))
    return [(s, e) for s, e in slots if (e - s) >= timedelta(minutes=min_minutes)]


@dataclass
class PlanItem:
    title: str
    duration_min: int
    priority: int = 2
    fixed_start: datetime | None = None  # a commitment at a stated time
    deadline: datetime | None = None


@dataclass
class Placed:
    title: str
    start: datetime | None
    end: datetime | None
    priority: int
    fixed: bool
    conflict: str = ""


def propose(items: list[PlanItem], busy: list[Interval], window_start: datetime, window_end: datetime,
            buffer_min: int = 10) -> list[Placed]:
    """Greedy: fixed commitments first, then by deadline/priority into the earliest slot that fits.

    ponytail: greedy first-fit, not an optimiser. Good enough for one person's day; swap for a
    constraint solver if users routinely over-book.
    """
    placed: list[Placed] = []
    busy = list(busy)
    buf = timedelta(minutes=buffer_min)
    for it in [i for i in items if i.fixed_start]:
        end = it.fixed_start + timedelta(minutes=it.duration_min)
        clash = any(s < end and it.fixed_start < e for s, e in busy)
        placed.append(Placed(it.title, it.fixed_start, end, it.priority, True,
                             "Overlaps an existing calendar event" if clash else ""))
        busy.append((it.fixed_start, end))
    flexible = sorted((i for i in items if not i.fixed_start),
                      key=lambda i: (i.deadline or window_end + timedelta(days=365), i.priority))
    for it in flexible:
        need = timedelta(minutes=it.duration_min)
        padded = [(s - buf, e + buf) for s, e in busy]
        spot = next(((s, s + need) for s, e in free_slots(padded, window_start, window_end, 1) if e - s >= need),
                    None)
        if not spot:
            placed.append(Placed(it.title, None, None, it.priority, False, "No free time left today"))
            continue
        late = it.deadline and spot[1] > it.deadline
        placed.append(Placed(it.title, spot[0], spot[1], it.priority, False, "Ends after its deadline" if late else ""))
        busy.append(spot)
    return sorted(placed, key=lambda p: (p.start is None, p.start or window_end))

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.core.db import utcnow


def tz(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def local_today(tzname: str, now: datetime | None = None) -> date:
    return (now or utcnow()).astimezone(tz(tzname)).date()


def day_bounds(tzname: str, day: date) -> tuple[datetime, datetime]:
    """UTC [start, end) for a local calendar day."""
    z = tz(tzname)
    start = datetime.combine(day, time.min, tzinfo=z)
    return start.astimezone(timezone.utc), (start + timedelta(days=1)).astimezone(timezone.utc)


def at_local(tzname: str, day: date, hhmm: str) -> datetime:
    h, m = (int(x) for x in hhmm.split(":"))
    return datetime.combine(day, time(h, m), tzinfo=tz(tzname)).astimezone(timezone.utc)

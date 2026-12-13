"""Aggregates the user's calendar providers. Callers never talk to a provider directly."""
import logging
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations import google_calendar
from app.integrations.calendar_base import CalendarError, CalendarProvider
from app.integrations.local_calendar import LocalCalendar
from app.models import Integration, User
from app.schemas.productivity import EventOut

log = logging.getLogger("deskos.calendar")


def google_row(db: Session, user: User) -> Integration | None:
    return db.scalar(select(Integration).where(Integration.user_id == user.id,
                                               Integration.provider == google_calendar.PROVIDER))


def providers(db: Session, user: User) -> list[CalendarProvider]:
    out: list[CalendarProvider] = [LocalCalendar(db, user)]
    row = google_row(db, user)
    if row and row.status == "connected" and google_calendar.configured():
        out.append(google_calendar.GoogleCalendar(db, row))
    return out


def events(db: Session, user: User, start: datetime, end: datetime) -> tuple[list[EventOut], list[dict]]:
    all_events, warnings = [], []
    for p in providers(db, user):
        try:
            all_events += p.list_events(start, end)
        except CalendarError as e:
            log.warning("calendar %s failed for user %s: %s", p.name, user.id, e)
            warnings.append({"provider": p.name, "message": str(e), "needs_reconnect": e.needs_reconnect})
    row = google_row(db, user)
    if row and row.status == "revoked" and not any(w["provider"] == "google" for w in warnings):
        warnings.append({"provider": "google", "message": "Google Calendar needs to be reconnected.",
                         "needs_reconnect": True})
    return sorted(all_events, key=lambda e: e.start), warnings


def write_target(db: Session, user: User) -> CalendarProvider:
    """New events go to the external calendar when one is connected, else DESKOS's own calendar."""
    return providers(db, user)[-1]


def provider_for(db: Session, user: User, event_id: str) -> CalendarProvider:
    prefix = event_id.split(":", 1)[0]
    for p in providers(db, user):
        if p.name == prefix:
            return p
    raise CalendarError(f"Calendar '{prefix}' is not connected", needs_reconnect=prefix == "google")

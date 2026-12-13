"""Calendar provider contract. Google today; Outlook can implement the same four methods later."""
from datetime import datetime
from typing import Protocol

from app.schemas.productivity import EventIn, EventOut


class CalendarError(Exception):
    """Provider unreachable or authorization lost. `needs_reconnect` means the user must re-authorize."""

    def __init__(self, message: str, needs_reconnect: bool = False):
        super().__init__(message)
        self.needs_reconnect = needs_reconnect


class CalendarProvider(Protocol):
    name: str

    def list_events(self, start: datetime, end: datetime) -> list[EventOut]: ...
    def create_event(self, event: EventIn) -> EventOut: ...
    def update_event(self, event_id: str, event: EventIn) -> EventOut: ...
    def delete_event(self, event_id: str) -> None: ...

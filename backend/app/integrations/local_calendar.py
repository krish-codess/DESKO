from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models import LocalEvent, User
from app.repositories.scoped import owned, scoped
from app.schemas.productivity import EventIn, EventOut


def _out(e: LocalEvent) -> EventOut:
    return EventOut(id=f"local:{e.id}", title=e.title, start=e.start, end=e.end, location=e.location,
                    calendar="DESKOS", provider="local")


def _id(event_id: str) -> int:
    try:
        return int(event_id.removeprefix("local:"))
    except ValueError:
        raise HTTPException(404, "Event not found")


class LocalCalendar:
    name = "local"

    def __init__(self, db: Session, user: User):
        self.db, self.user = db, user

    def list_events(self, start: datetime, end: datetime) -> list[EventOut]:
        q = scoped(LocalEvent, self.user).where(LocalEvent.end > start, LocalEvent.start < end)
        return [_out(e) for e in self.db.scalars(q.order_by(LocalEvent.start))]

    def create_event(self, event: EventIn) -> EventOut:
        e = LocalEvent(user_id=self.user.id, **event.model_dump())
        self.db.add(e)
        self.db.commit()
        return _out(e)

    def update_event(self, event_id: str, event: EventIn) -> EventOut:
        e = owned(self.db, LocalEvent, _id(event_id), self.user)
        for k, v in event.model_dump().items():
            setattr(e, k, v)
        self.db.commit()
        return _out(e)

    def delete_event(self, event_id: str) -> None:
        self.db.delete(owned(self.db, LocalEvent, _id(event_id), self.user))
        self.db.commit()

from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db, utcnow
from app.core.deps import current_user
from app.models import PushSubscription, Reminder, ReminderEvent, User
from app.notifications import push
from app.repositories.scoped import apply_patch, owned, scoped
from app.services import reminders
from app.websocket.hub import hub

router = APIRouter(prefix="/api", tags=["reminders"])
HHMM = r"^(([01]\d|2[0-3]):[0-5]\d)?$"
KINDS = r"^(water|meal|workout|task|meeting|deadline|follow_up|custom)$"


class ReminderIn(BaseModel):
    kind: str = Field(default="custom", pattern=KINDS)
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(default="", max_length=500)
    time_of_day: str = Field(default="", pattern=HHMM)
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    every_minutes: int | None = Field(default=None, ge=15, le=24 * 60)
    window_start: str = Field(default="", pattern=HHMM)
    window_end: str = Field(default="", pattern=HHMM)
    fire_at: datetime | None = None
    enabled: bool = True
    sound: bool = False

    @model_validator(mode="after")
    def _one_rule(self):
        if sum(bool(x) for x in (self.time_of_day, self.every_minutes, self.fire_at)) != 1:
            raise ValueError("Set exactly one of time_of_day, every_minutes or fire_at")
        if any(d < 0 or d > 6 for d in self.weekdays):
            raise ValueError("weekdays must be 0 (Mon) … 6 (Sun)")
        return self


def _out(r: Reminder) -> dict:
    return {k: getattr(r, k) for k in ("id", "kind", "title", "body", "time_of_day", "weekdays", "every_minutes",
                                       "window_start", "window_end", "fire_at", "next_fire_at", "snoozed_until",
                                       "enabled", "sound")} | {"derived": r.source_key is not None}


@router.get("/reminders")
def list_reminders(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_out(r) for r in db.scalars(scoped(Reminder, user).where(Reminder.source_key.is_(None))
                                        .order_by(Reminder.id))]


@router.post("/reminders", status_code=201)
def create(body: ReminderIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = Reminder(user_id=user.id, **body.model_dump())
    reminders.schedule(db, r, user)
    db.add(r)
    db.commit()
    hub.invalidate(user.id, "reminders")
    return _out(r)


@router.put("/reminders/{rid}")
def update(rid: int, body: ReminderIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = owned(db, Reminder, rid, user)
    apply_patch(r, body.model_dump())
    reminders.schedule(db, r, user)
    db.commit()
    hub.invalidate(user.id, "reminders")
    return _out(r)


@router.delete("/reminders/{rid}", status_code=204)
def remove(rid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, Reminder, rid, user))
    db.commit()
    hub.invalidate(user.id, "reminders")


@router.get("/reminders/upcoming")
def upcoming(user: User = Depends(current_user), db: Session = Depends(get_db)):
    now = utcnow()
    rows = db.scalars(scoped(Reminder, user).where(Reminder.enabled.is_(True), Reminder.next_fire_at.is_not(None),
                                                   Reminder.next_fire_at <= now + timedelta(hours=24))
                      .order_by(Reminder.next_fire_at).limit(12)).all()
    pending = db.scalars(scoped(ReminderEvent, user).where(ReminderEvent.status == "pending",
                                                           ReminderEvent.fired_at >= now - timedelta(hours=12))
                         .order_by(ReminderEvent.fired_at.desc()).limit(10)).all()
    return {"upcoming": [_out(r) for r in rows], "pending": [_event(e) for e in pending]}


def _event(e: ReminderEvent) -> dict:
    return {"id": e.id, "kind": e.kind, "title": e.title, "body": e.body, "fired_at": e.fired_at,
            "status": e.status, "acted_at": e.acted_at}


@router.get("/reminders/history")
def history(days: int = 7, user: User = Depends(current_user), db: Session = Depends(get_db)):
    since = utcnow() - timedelta(days=min(max(days, 1), 90))
    return [_event(e) for e in db.scalars(scoped(ReminderEvent, user).where(ReminderEvent.fired_at >= since)
                                          .order_by(ReminderEvent.fired_at.desc()).limit(200))]


@router.post("/reminders/events/{eid}/dismiss")
def dismiss(eid: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    e = owned(db, ReminderEvent, eid, user)
    e.status, e.acted_at = "dismissed", utcnow()
    db.commit()
    hub.invalidate(user.id, "reminders")
    return _event(e)


class SnoozeIn(BaseModel):
    minutes: int = Field(default=10, ge=1, le=24 * 60)


@router.post("/reminders/events/{eid}/snooze")
def snooze(eid: int, body: SnoozeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    e = owned(db, ReminderEvent, eid, user)
    reminders.snooze(db, e, body.minutes)
    hub.invalidate(user.id, "reminders")
    return _event(e)


@router.post("/reminders/reschedule-all", status_code=204)
def reschedule_all(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Recompute after timezone/quiet-hours changes."""
    for r in db.scalars(scoped(Reminder, user).where(Reminder.enabled.is_(True))):
        reminders.schedule(db, r, user)
    db.commit()


# --- push subscriptions ------------------------------------------------------
class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSub(BaseModel):
    endpoint: str = Field(max_length=2000, pattern=r"^https://")
    keys: PushKeys


@router.get("/push/key")
def push_key():
    return {"enabled": push.enabled(), "public_key": get_settings().vapid_public_key or None}


@router.post("/push/subscribe", status_code=204)
def subscribe(body: PushSub, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not push.enabled():
        raise HTTPException(503, "Push notifications are not configured on this server")
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if existing:
        db.delete(existing)
        db.flush()
    db.add(PushSubscription(user_id=user.id, endpoint=body.endpoint, p256dh=body.keys.p256dh, auth=body.keys.auth))
    db.commit()


@router.post("/push/unsubscribe", status_code=204)
def unsubscribe(body: PushSub, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(PushSubscription).where(PushSubscription.user_id == user.id,
                                              PushSubscription.endpoint == body.endpoint))
    db.commit()

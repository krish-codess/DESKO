"""Pomodoro state machine. The server owns the clock so every screen shows the same timer."""
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.core.timeutil import day_bounds, local_today
from app.models import FocusSession, Task, User
from app.repositories.scoped import owned, scoped
from app.schemas.productivity import FocusState
from app.services.user_settings import load_settings


def elapsed(s: FocusSession, now: datetime) -> int:
    running = int((now - s.resumed_at).total_seconds()) if s.resumed_at else 0
    return min(s.accumulated_seconds + running, s.planned_seconds)


def _active(db: Session, user: User) -> FocusSession | None:
    return db.scalar(scoped(FocusSession, user).where(FocusSession.ended_at.is_(None))
                     .order_by(FocusSession.id.desc()))


def _settle(db: Session, s: FocusSession | None, now: datetime) -> FocusSession | None:
    """Close a session whose time ran out. Returns the still-active session, if any."""
    if s and elapsed(s, now) >= s.planned_seconds:
        s.accumulated_seconds, s.resumed_at, s.ended_at, s.completed = s.planned_seconds, None, now, True
        db.commit()
        return None
    return s


def state(db: Session, user: User, now: datetime | None = None) -> FocusState:
    now = now or utcnow()
    s = _settle(db, _active(db, user), now)
    prefs = load_settings(db, user).preferences
    start, end = day_bounds(user.timezone, local_today(user.timezone, now))
    today = db.scalars(scoped(FocusSession, user).where(
        FocusSession.kind == "focus", FocusSession.started_at >= start, FocusSession.started_at < end)).all()
    base = dict(server_time=now, focus_minutes=prefs.focus_minutes, break_minutes=prefs.break_minutes,
                completed_today=sum(1 for x in today if x.completed),
                focus_seconds_today=sum(elapsed(x, now) for x in today))
    if not s:
        return FocusState(**base)
    task = db.get(Task, s.task_id) if s.task_id else None
    return FocusState(**base, id=s.id, kind=s.kind, state="running" if s.resumed_at else "paused",
                      planned_seconds=s.planned_seconds, elapsed_seconds=elapsed(s, now),
                      task_id=s.task_id, task_title=task.title if task else None)


def start(db: Session, user: User, kind: str, minutes: int | None, task_id: int | None) -> FocusState:
    now = utcnow()
    if task_id is not None:
        owned(db, Task, task_id, user)
    current = _settle(db, _active(db, user), now)
    if current:  # starting a new one abandons the old
        current.accumulated_seconds, current.resumed_at, current.ended_at = elapsed(current, now), None, now
    prefs = load_settings(db, user).preferences
    minutes = minutes or (prefs.focus_minutes if kind == "focus" else prefs.break_minutes)
    db.add(FocusSession(user_id=user.id, kind=kind, task_id=task_id, planned_seconds=minutes * 60,
                        resumed_at=now, started_at=now))
    db.commit()
    return state(db, user, now)


def pause(db: Session, user: User) -> FocusState:
    now = utcnow()
    s = _settle(db, _active(db, user), now)
    if not s:
        raise HTTPException(409, "No running session")
    if s.resumed_at:
        s.accumulated_seconds, s.resumed_at = elapsed(s, now), None
        db.commit()
    return state(db, user, now)


def resume(db: Session, user: User) -> FocusState:
    now = utcnow()
    s = _settle(db, _active(db, user), now)
    if not s:
        raise HTTPException(409, "No paused session")
    if not s.resumed_at:
        s.resumed_at = now
        db.commit()
    return state(db, user, now)


def reset(db: Session, user: User) -> FocusState:
    now = utcnow()
    s = _active(db, user)
    if s:
        s.accumulated_seconds, s.resumed_at, s.ended_at = elapsed(s, now), None, now
        db.commit()
    return state(db, user, now)


def focus_seconds_between(db: Session, user: User, start: datetime, end: datetime) -> int:
    now = utcnow()
    rows = db.scalars(select(FocusSession).where(
        FocusSession.user_id == user.id, FocusSession.kind == "focus",
        FocusSession.started_at >= start, FocusSession.started_at < end)).all()
    return sum(elapsed(x, now) for x in rows)

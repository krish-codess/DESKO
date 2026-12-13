from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import client_ip, current_user
from app.core.timeutil import at_local, day_bounds, local_today
from app.integrations.calendar_base import CalendarError
from app.models import User
from app.schemas.productivity import EventIn, EventOut
from app.services import calendar
from app.services.scheduling import free_slots
from app.services.user_settings import load_settings
from app.websocket.hub import hub

router = APIRouter(prefix="/api/agenda", tags=["agenda"])


class FreeBlock(BaseModel):
    start: datetime
    end: datetime


class Agenda(BaseModel):
    events: list[EventOut]
    free: list[FreeBlock]
    warnings: list[dict]
    google_connected: bool


def _fail(e: CalendarError):
    raise HTTPException(409 if e.needs_reconnect else 502, str(e))


@router.get("/today", response_model=Agenda)
def today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    day = local_today(user.timezone)
    start, end = day_bounds(user.timezone, day)
    evs, warnings = calendar.events(db, user, start, end)
    prefs = load_settings(db, user).preferences
    ws, we = at_local(user.timezone, day, prefs.workday_start), at_local(user.timezone, day, prefs.workday_end)
    busy = [(e.start, e.end) for e in evs if not e.all_day]
    free = free_slots(busy, max(ws, utcnow()), we, 20)
    row = calendar.google_row(db, user)
    return Agenda(events=evs, free=[FreeBlock(start=s, end=e) for s, e in free], warnings=warnings,
                  google_connected=bool(row and row.status == "connected"))


@router.get("/range", response_model=Agenda)
def range_(start: datetime, end: datetime, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if end <= start or end - start > timedelta(days=62):
        raise HTTPException(400, "Range must be positive and at most 62 days")
    evs, warnings = calendar.events(db, user, start, end)
    row = calendar.google_row(db, user)
    return Agenda(events=evs, free=[], warnings=warnings, google_connected=bool(row and row.status == "connected"))


# Mutations below are only invoked from explicit user actions in the UI (confirm step) or the
# planner's /approve endpoint. Nothing in DESKOS edits a calendar on its own.
@router.post("/events", response_model=EventOut, status_code=201)
def create(body: EventIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.end <= body.start:
        raise HTTPException(400, "Event must end after it starts")
    try:
        ev = calendar.write_target(db, user).create_event(body)
    except CalendarError as e:
        _fail(e)
    audit(db, user.id, "calendar_event_created", client_ip(request), provider=ev.provider)
    db.commit()
    hub.invalidate(user.id, "agenda")
    return ev


@router.put("/events/{event_id}", response_model=EventOut)
def update(event_id: str, body: EventIn, request: Request, user: User = Depends(current_user),
           db: Session = Depends(get_db)):
    try:
        ev = calendar.provider_for(db, user, event_id).update_event(event_id, body)
    except CalendarError as e:
        _fail(e)
    audit(db, user.id, "calendar_event_updated", client_ip(request), event=event_id)
    db.commit()
    hub.invalidate(user.id, "agenda")
    return ev


@router.delete("/events/{event_id}", status_code=204)
def delete(event_id: str, request: Request, confirm: bool = Query(False), user: User = Depends(current_user),
           db: Session = Depends(get_db)):
    if not confirm:
        raise HTTPException(400, "Deleting an event requires confirm=true")
    try:
        calendar.provider_for(db, user, event_id).delete_event(event_id)
    except CalendarError as e:
        _fail(e)
    audit(db, user.id, "calendar_event_deleted", client_ip(request), event=event_id)
    db.commit()
    hub.invalidate(user.id, "agenda")

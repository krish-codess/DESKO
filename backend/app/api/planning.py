"""Morning planning: parse → propose → (user edits) → approve. Only /approve writes anything."""
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai import parser
from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import client_ip, current_user
from app.core.ratelimit import limit
from app.core.timeutil import at_local, day_bounds, local_today
from app.integrations.calendar_base import CalendarError
from app.models import Task, User
from app.schemas.productivity import EventIn
from app.services import calendar
from app.services.scheduling import PlanItem, propose
from app.services.user_settings import load_settings
from app.websocket.hub import hub

router = APIRouter(prefix="/api/planning", tags=["planning"])


class ParseIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


@router.post("/parse", dependencies=[Depends(limit("ai-parse", 30, 600))])
def parse(body: ParseIn, _: User = Depends(current_user)):
    items, source, error = parser.parse(body.text)
    return {"items": [i.model_dump() for i in items], "source": source, "warning": error}


class ProposeIn(BaseModel):
    items: list[parser.ParsedItem] = Field(max_length=40)


@router.post("/propose")
def propose_schedule(body: ProposeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    day = local_today(user.timezone)
    prefs = load_settings(db, user).preferences
    start, end = day_bounds(user.timezone, day)
    events, warnings = calendar.events(db, user, start, end)
    now = utcnow()
    ws = max(at_local(user.timezone, day, prefs.workday_start), now + timedelta(minutes=5))
    we = at_local(user.timezone, day, prefs.workday_end)
    items = [PlanItem(title=i.title, duration_min=i.duration_min, priority=i.priority,
                      fixed_start=at_local(user.timezone, day, i.fixed_time) if i.fixed_time else None,
                      deadline=at_local(user.timezone, day, i.deadline) if i.deadline else None)
             for i in body.items]
    placed = propose(items, [(e.start, e.end) for e in events if not e.all_day], ws, we)
    return {
        "proposal": [p.__dict__ for p in placed],
        "existing": [e.model_dump() for e in events],
        "window": {"start": ws, "end": we},
        "warnings": warnings,
        "free_minutes": max(0, int((we - ws).total_seconds() // 60)
                            - sum(int((min(e.end, we) - max(e.start, ws)).total_seconds() // 60)
                                  for e in events if not e.all_day and e.end > ws and e.start < we)),
    }


class ApprovedItem(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    start: datetime | None
    end: datetime | None
    priority: int = Field(default=2, ge=1, le=3)
    create_event: bool = False


class ApproveIn(BaseModel):
    items: list[ApprovedItem] = Field(max_length=40)


@router.post("/approve")
def approve(body: ApproveIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The explicit approval step. Creates tasks, and calendar events only for items the user ticked."""
    target = calendar.write_target(db, user) if any(i.create_event for i in body.items) else None
    created_tasks, created_events, errors = 0, 0, []
    for it in body.items:
        if it.start and it.end and it.end <= it.start:
            raise HTTPException(400, f"'{it.title}' ends before it starts")
        duration = int((it.end - it.start).total_seconds() // 60) if it.start and it.end else None
        db.add(Task(user_id=user.id, title=it.title, priority=it.priority, scheduled_start=it.start,
                    duration_min=duration, is_today=True))
        created_tasks += 1
        if it.create_event and it.start and it.end and target:
            try:
                target.create_event(EventIn(title=it.title, start=it.start, end=it.end))
                created_events += 1
            except CalendarError as e:
                errors.append(f"{it.title}: {e}")
    audit(db, user.id, "plan_approved", client_ip(request), tasks=created_tasks, events=created_events,
          provider=target.name if target else None)
    db.commit()
    hub.invalidate(user.id, "tasks", "agenda", "progress")
    return {"tasks": created_tasks, "events": created_events, "errors": errors}

"""Career tracker. DESKOS only displays and lightly edits application state; the external job
system owns discovery and submission. Nothing here contacts recruiters or submits applications."""
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db, utcnow
from app.core.deps import current_user
from app.core.ratelimit import limit
from app.core.security import hash_token
from app.core.timeutil import local_today
from app.models import CareerApplication, Integration, User
from app.repositories.scoped import apply_patch, owned, scoped
from app.websocket.hub import hub

router = APIRouter(prefix="/api/career", tags=["career"])
STATUS = r"^(saved|applied|screening|interview|offer|shortlisted|rejected|withdrawn|ghosted)$"


class ApplicationIn(BaseModel):
    external_id: str | None = Field(default=None, max_length=120)
    company: str = Field(min_length=1, max_length=200)
    role: str = Field(min_length=1, max_length=200)
    applied_on: date | None = None
    status: str = Field(default="applied", pattern=STATUS)
    recruiter_name: str = Field(default="", max_length=120)
    recruiter_contact: str = Field(default="", max_length=200)
    interview_at: datetime | None = None
    last_interaction_at: datetime | None = None
    next_follow_up: date | None = None
    notes: str = Field(default="", max_length=5000)


class ApplicationPatch(BaseModel):
    company: str | None = Field(default=None, min_length=1, max_length=200)
    role: str | None = Field(default=None, min_length=1, max_length=200)
    applied_on: date | None = None
    status: str | None = Field(default=None, pattern=STATUS)
    recruiter_name: str | None = Field(default=None, max_length=120)
    recruiter_contact: str | None = Field(default=None, max_length=200)
    interview_at: datetime | None = None
    last_interaction_at: datetime | None = None
    next_follow_up: date | None = None
    notes: str | None = Field(default=None, max_length=5000)


class WebhookBatch(BaseModel):
    applications: list[ApplicationIn] = Field(max_length=500)


def _out(a: CareerApplication) -> dict:
    return {c: getattr(a, c) for c in ("id", "external_id", "company", "role", "applied_on", "status",
                                        "recruiter_name", "recruiter_contact", "interview_at",
                                        "last_interaction_at", "next_follow_up", "notes", "source", "updated_at")}


@router.get("")
def list_apps(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_out(a) for a in db.scalars(scoped(CareerApplication, user).order_by(CareerApplication.updated_at.desc()))]


@router.get("/summary")
def summary(user: User = Depends(current_user), db: Session = Depends(get_db)):
    apps = db.scalars(scoped(CareerApplication, user)).all()
    now, today = utcnow(), local_today(user.timezone)
    counts: dict[str, int] = {}
    for a in apps:
        counts[a.status] = counts.get(a.status, 0) + 1
    active = [a for a in apps if a.status not in ("rejected", "withdrawn")]
    return {
        "total": len(apps),
        "counts": counts,
        "pending_responses": sum(1 for a in active if a.status in ("applied", "screening")),
        "interviews": sorted((_out(a) for a in apps if a.interview_at and a.interview_at >= now),
                             key=lambda x: x["interview_at"])[:5],
        "follow_ups": sorted((_out(a) for a in active if a.next_follow_up and a.next_follow_up <= today + timedelta(days=3)),
                             key=lambda x: x["next_follow_up"])[:5],
        "recent": [_out(a) for a in sorted(apps, key=lambda a: a.updated_at, reverse=True)[:6]],
    }


@router.post("", status_code=201)
def create(body: ApplicationIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = CareerApplication(user_id=user.id, source="manual", **body.model_dump())
    db.add(a)
    db.commit()
    hub.invalidate(user.id, "career")
    return _out(a)


@router.patch("/{app_id}")
def patch(app_id: int, body: ApplicationPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    a = owned(db, CareerApplication, app_id, user)
    apply_patch(a, body.model_dump(exclude_unset=True))
    db.commit()
    hub.invalidate(user.id, "career")
    return _out(a)


@router.delete("/{app_id}", status_code=204)
def remove(app_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, CareerApplication, app_id, user))
    db.commit()
    hub.invalidate(user.id, "career")


@router.post("/webhook", dependencies=[Depends(limit("career-webhook", 120, 60))])
def webhook(body: WebhookBatch, authorization: str = Header(default=""), db: Session = Depends(get_db)):
    """Inbound sync from the external career system. Upserts by external_id. See docs/api.md."""
    token = authorization.removeprefix("Bearer ").strip()
    row = db.scalar(select(Integration).where(Integration.lookup_hash == hash_token(token),
                                              Integration.provider == "career_tracker"))
    if not token or not row or row.status != "connected":
        raise HTTPException(401, "Invalid career integration token")
    created = updated = 0
    for item in body.applications:
        if not item.external_id:
            raise HTTPException(422, "Every webhook application needs an external_id")
        a = db.scalar(select(CareerApplication).where(CareerApplication.user_id == row.user_id,
                                                      CareerApplication.external_id == item.external_id))
        if a:
            apply_patch(a, item.model_dump(exclude_unset=True))
            a.source = "webhook"
            updated += 1
        else:
            db.add(CareerApplication(user_id=row.user_id, source="webhook", **item.model_dump()))
            created += 1
    db.commit()
    hub.invalidate(row.user_id, "career")
    return {"created": created, "updated": updated}

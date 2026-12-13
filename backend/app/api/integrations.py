import time

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.audit import audit
from app.core.db import get_db
from app.core.deps import client_ip, current_user
from app.core.security import encrypt, hash_token, new_token, sign, unsign
from app.integrations import google_calendar
from app.integrations.calendar_base import CalendarError
from app.models import Integration, User

router = APIRouter(prefix="/api/integrations", tags=["integrations"])
CAREER = "career_tracker"


class IntegrationStatus(BaseModel):
    provider: str
    available: bool
    status: str  # not_connected | connected | revoked | error
    meta: dict = {}


def _row(db: Session, user: User, provider: str) -> Integration | None:
    return db.scalar(select(Integration).where(Integration.user_id == user.id, Integration.provider == provider))


@router.get("", response_model=list[IntegrationStatus])
def list_integrations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    g, c = _row(db, user, google_calendar.PROVIDER), _row(db, user, CAREER)
    return [
        IntegrationStatus(provider="google_calendar", available=google_calendar.configured(),
                          status=g.status if g else "not_connected", meta={"calendars": g.meta.get("calendars")} if g else {}),
        IntegrationStatus(provider=CAREER, available=True, status=c.status if c else "not_connected",
                          meta={"created_at": c.created_at.isoformat()} if c else {}),
    ]


# --- Google Calendar -------------------------------------------------------
@router.get("/google/connect")
def google_connect(user: User = Depends(current_user)):
    if not google_calendar.configured():
        raise HTTPException(503, "Google Calendar is not configured on this server (GOOGLE_CLIENT_ID/SECRET)")
    return {"url": google_calendar.auth_url(sign(f"{user.id}:{int(time.time())}"))}


@router.get("/google/callback")
def google_callback(request: Request, state: str = "", code: str = "", error: str = "",
                    db: Session = Depends(get_db)):
    """Browser redirect target. Auth comes from the signed, time-limited `state`, not a header."""
    value = unsign(state)
    if not value:
        raise HTTPException(400, "Invalid OAuth state")
    user_id, ts = (int(x) for x in value.split(":"))
    if time.time() - ts > 600:
        raise HTTPException(400, "OAuth flow expired, try again")
    if error or not code:
        return RedirectResponse("/settings?integration=google&result=denied")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(400, "Unknown user")
    try:
        tokens = google_calendar.exchange_code(code)
    except CalendarError:
        return RedirectResponse("/settings?integration=google&result=error")
    row = _row(db, user, google_calendar.PROVIDER) or Integration(user_id=user.id, provider=google_calendar.PROVIDER,
                                                                   meta={})
    google_calendar.save_tokens(row, tokens)
    db.add(row)
    audit(db, user.id, "integration_connected", client_ip(request), provider="google_calendar")
    db.commit()
    return RedirectResponse("/settings?integration=google&result=connected")


@router.get("/google/calendars")
def google_calendars(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = _row(db, user, google_calendar.PROVIDER)
    if not row or row.status != "connected":
        raise HTTPException(409, "Google Calendar not connected")
    try:
        cals = google_calendar.GoogleCalendar(db, row).calendars()
    except CalendarError as e:
        raise HTTPException(409 if e.needs_reconnect else 502, str(e))
    selected = row.meta.get("calendars") or ["primary"]
    return [c | {"selected": c["id"] in selected or (c["primary"] and "primary" in selected)} for c in cals]


class CalendarSelection(BaseModel):
    calendars: list[str]


@router.put("/google/calendars", status_code=204)
def select_calendars(body: CalendarSelection, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = _row(db, user, google_calendar.PROVIDER)
    if not row:
        raise HTTPException(409, "Google Calendar not connected")
    row.meta = {**row.meta, "calendars": body.calendars[:20] or ["primary"]}
    db.commit()


@router.delete("/google", status_code=204)
def google_disconnect(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = _row(db, user, google_calendar.PROVIDER)
    if row:
        google_calendar.revoke(row)
        db.delete(row)
        audit(db, user.id, "integration_revoked", client_ip(request), provider="google_calendar")
        db.commit()


# --- Career tracker (inbound webhook token) --------------------------------
@router.post("/career/token")
def career_token(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """(Re)issue the token the external job system uses. Shown once; rotating invalidates the old one."""
    token = new_token("dc_")
    row = _row(db, user, CAREER) or Integration(user_id=user.id, provider=CAREER, meta={})
    row.secret, row.lookup_hash, row.status = encrypt("issued"), hash_token(token), "connected"
    db.add(row)
    audit(db, user.id, "career_token_issued", client_ip(request))
    db.commit()
    return {"token": token, "webhook_url": f"{str(request.base_url).rstrip('/')}/api/career/webhook"}


@router.delete("/career", status_code=204)
def career_disconnect(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = _row(db, user, CAREER)
    if row:
        db.delete(row)
        audit(db, user.id, "integration_revoked", client_ip(request), provider=CAREER)
        db.commit()



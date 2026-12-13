from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import client_ip, current_user
from app.core.security import hash_token, new_token
from app.core.timeutil import day_bounds, local_today
from app.models import AppUsage, Device, User
from app.repositories.scoped import owned, scoped
from app.services import devices
from app.services.user_settings import load_settings
from app.websocket.hub import hub

router = APIRouter(prefix="/api/devices", tags=["devices"])
agent_router = APIRouter(prefix="/api/agent", tags=["agent"])


class DeviceOut(BaseModel):
    id: int
    name: str
    online: bool
    paused: bool
    created_at: datetime
    last_seen_at: datetime | None
    latest: dict


class DeviceIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class DevicePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    paused: bool | None = None


def _out(d: Device) -> DeviceOut:
    return DeviceOut(id=d.id, name=d.name, online=devices.is_online(d.id), paused=d.paused, created_at=d.created_at,
                     last_seen_at=d.last_seen_at, latest=d.latest or {})


@router.get("", response_model=list[DeviceOut])
def list_devices(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_out(d) for d in db.scalars(scoped(Device, user).where(Device.revoked_at.is_(None)).order_by(Device.id))]


@router.post("", status_code=201)
def pair(body: DeviceIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Creates a device and returns its agent token exactly once."""
    token = new_token("da_")
    d = Device(user_id=user.id, name=body.name, token_hash=hash_token(token), latest={})
    db.add(d)
    db.flush()
    audit(db, user.id, "device_paired", client_ip(request), device_id=d.id)
    db.commit()
    return {"device": _out(d), "token": token}


@router.patch("/{device_id}", response_model=DeviceOut)
def patch(device_id: int, body: DevicePatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    d = owned(db, Device, device_id, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(d, k, v)
    db.commit()
    hub.invalidate(user.id, "devices")
    return _out(d)


@router.delete("/{device_id}", status_code=204)
def unpair(device_id: int, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    d = owned(db, Device, device_id, user)
    db.delete(d)  # token is gone with the row; a connected agent is dropped on its next report
    audit(db, user.id, "device_removed", client_ip(request), device_id=device_id)
    db.commit()
    hub.invalidate(user.id, "devices")


@router.get("/apps")
def active_apps(user: User = Depends(current_user), db: Session = Depends(get_db)):
    privacy = load_settings(db, user).privacy
    if not privacy.track_active_apps:
        return {"enabled": False, "current": [], "today": []}
    start, end = day_bounds(user.timezone, local_today(user.timezone))
    rows = db.scalars(scoped(AppUsage, user).where(AppUsage.started_at >= start, AppUsage.started_at < end)).all()
    totals: dict[str, float] = {}
    for r in rows:
        totals[r.app] = totals.get(r.app, 0) + (r.ended_at - r.started_at).total_seconds() + devices.INTERVAL
    current = []
    stale = utcnow() - timedelta(seconds=devices.INTERVAL * 3)
    for d in db.scalars(scoped(Device, user).where(Device.revoked_at.is_(None))):
        last = next((r for r in sorted(rows, key=lambda r: r.id, reverse=True) if r.device_id == d.id), None)
        if last and last.ended_at >= stale and devices.is_online(d.id):
            current.append({"device": d.name, "app": last.app, "title": last.title, "since": last.started_at})
    today = sorted(({"app": a, "seconds": int(s)} for a, s in totals.items()), key=lambda x: -x["seconds"])[:8]
    return {"enabled": True, "current": current, "today": today}


@router.delete("/apps/history", status_code=204)
def clear_app_history(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(AppUsage).where(AppUsage.user_id == user.id))
    db.commit()
    hub.invalidate(user.id, "apps")


@agent_router.post("/telemetry")
def telemetry_http(payload: dict, authorization: str = Header(default=""), db: Session = Depends(get_db)):
    """HTTP fallback for agents behind proxies that block WebSockets."""
    device = devices.authenticate(db, authorization.removeprefix("Bearer ").strip())
    if not device:
        raise HTTPException(401, "Unknown or revoked device")
    return devices.ingest(db, device.id, {"metrics": payload.get("metrics")})

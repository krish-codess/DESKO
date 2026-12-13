"""Laptop agent registry and telemetry ingestion."""
from datetime import timedelta

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.core.security import hash_token
from app.models import AppUsage, Device, User
from app.services.user_settings import load_settings
from app.websocket.hub import hub

INTERVAL = 5  # seconds between agent reports
_online: set[int] = set()


class _M(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Cpu(_M):
    percent: float | None = None
    cores: int | None = None
    freq_mhz: float | None = None
    temp_c: float | None = None


class Memory(_M):
    percent: float | None = None
    used: int | None = None
    total: int | None = None


class Gpu(_M):
    name: str = Field(default="", max_length=120)
    percent: float | None = None
    mem_used: int | None = None
    mem_total: int | None = None
    temp_c: float | None = None


class Disk(_M):
    mount: str = Field(max_length=60)
    percent: float
    used: int
    total: int


class Network(_M):
    sent_bps: float | None = None
    recv_bps: float | None = None
    sent_total: int | None = None
    recv_total: int | None = None
    connected: bool | None = None


class Battery(_M):
    percent: float | None = None
    plugged: bool | None = None
    secs_left: int | None = None


class ActiveApp(_M):
    app: str = Field(max_length=120)
    title: str = Field(default="", max_length=300)


class Telemetry(_M):
    """Every field optional: the agent reports only what the hardware actually exposes."""

    hostname: str = Field(default="", max_length=120)
    os: str = Field(default="", max_length=120)
    uptime_s: int | None = None
    cpu: Cpu | None = None
    memory: Memory | None = None
    gpus: list[Gpu] = Field(default_factory=list, max_length=8)
    disks: list[Disk] = Field(default_factory=list, max_length=26)
    network: Network | None = None
    battery: Battery | None = None
    active_app: ActiveApp | None = None


def authenticate(db: Session, token: str) -> Device | None:
    d = db.scalar(select(Device).where(Device.token_hash == hash_token(token)))
    return d if d and not d.revoked_at else None


def agent_config(db: Session, device: Device) -> dict:
    privacy = load_settings(db, db.get(User, device.user_id)).privacy
    return {"type": "config", "paused": device.paused, "interval": INTERVAL,
            "track_active_apps": privacy.track_active_apps and not device.paused,
            "store_window_titles": privacy.store_window_titles}


def is_online(device_id: int) -> bool:
    return device_id in _online


def set_online(user_id: int, device_id: int, online: bool) -> None:
    (_online.add if online else _online.discard)(device_id)
    hub.invalidate(user_id, "devices")


def _record_app(db: Session, device: Device, app: ActiveApp, store_title: bool) -> None:
    now = utcnow()
    last = db.scalar(select(AppUsage).where(AppUsage.device_id == device.id).order_by(AppUsage.id.desc()))
    title = app.title if store_title else ""
    if last and last.app == app.app and last.title == title and now - last.ended_at < timedelta(seconds=INTERVAL * 3):
        last.ended_at = now
    else:
        db.add(AppUsage(user_id=device.user_id, device_id=device.id, app=app.app, title=title,
                        started_at=now, ended_at=now))


def ingest(db: Session, device_id: int, msg: dict) -> dict | None:
    device = db.get(Device, device_id)
    if not device or device.revoked_at:
        return None
    config = agent_config(db, device)
    try:
        t = Telemetry.model_validate(msg.get("metrics") or {})
    except ValidationError:
        return config | {"error": "invalid telemetry"}
    device.last_seen_at = utcnow()
    if not device.paused and msg.get("metrics"):  # empty = paused-agent heartbeat
        if t.active_app and config["track_active_apps"]:
            _record_app(db, device, t.active_app, config["store_window_titles"])
        snapshot = t.model_dump(mode="json", exclude={"active_app"} if not config["track_active_apps"] else set())
        if snapshot.get("active_app") and not config["store_window_titles"]:
            snapshot["active_app"]["title"] = ""
        snapshot["at"] = device.last_seen_at.isoformat()
        device.latest = snapshot
        hub.publish(device.user_id, {"type": "telemetry", "device_id": device.id, "metrics": snapshot})
    db.commit()
    return config

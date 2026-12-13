from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import Reminder, ReminderEvent, User
from app.schemas.settings import QuietHours
from app.services import reminders as svc

UTC = timezone.utc


def _r(**kw):
    kw.setdefault("weekdays", [])
    return Reminder(user_id=1, title="t", **kw)


def test_next_fire_time_of_day_in_user_zone():
    after = datetime(2026, 3, 2, 12, 0, tzinfo=UTC)  # Monday 17:30 in Kolkata
    n = svc.next_fire(_r(time_of_day="09:00"), "Asia/Kolkata", after)
    assert n == datetime(2026, 3, 3, 3, 30, tzinfo=UTC)  # 09:00 IST next day


def test_next_fire_weekdays_and_interval_window():
    after = datetime(2026, 3, 6, 22, 0, tzinfo=UTC)  # Friday
    assert svc.next_fire(_r(time_of_day="08:00", weekdays=[0]), "UTC", after) == datetime(2026, 3, 9, 8, 0, tzinfo=UTC)
    r = _r(every_minutes=90, window_start="09:00", window_end="12:00")
    assert svc.next_fire(r, "UTC", datetime(2026, 3, 2, 9, 30, tzinfo=UTC)) == datetime(2026, 3, 2, 10, 30, tzinfo=UTC)
    assert svc.next_fire(r, "UTC", datetime(2026, 3, 2, 12, 0, tzinfo=UTC)) == datetime(2026, 3, 3, 9, 0, tzinfo=UTC)


def test_one_shot_and_quiet_hours():
    at = datetime(2026, 3, 2, 23, 0, tzinfo=UTC)
    assert svc.next_fire(_r(fire_at=at), "UTC", at - timedelta(minutes=1)) == at
    assert svc.next_fire(_r(fire_at=at), "UTC", at) is None
    q = QuietHours(start="22:30", end="07:00")
    assert svc.defer_past_quiet(at, "UTC", q) == datetime(2026, 3, 3, 7, 0, tzinfo=UTC)
    assert svc.defer_past_quiet(datetime(2026, 3, 3, 6, 0, tzinfo=UTC), "UTC", q) == datetime(2026, 3, 3, 7, 0, tzinfo=UTC)
    noon = datetime(2026, 3, 3, 12, 0, tzinfo=UTC)
    assert svc.defer_past_quiet(noon, "UTC", q) == noon


def test_fire_snooze_dismiss(client, alice):
    soon = (datetime.now(UTC) + timedelta(seconds=1)).isoformat()
    r = client.post("/api/reminders", json={"title": "Stretch", "fire_at": soon}, headers=alice).json()
    assert r["next_fire_at"] is not None
    with SessionLocal() as db:
        fired = svc.fire_due(db, datetime.now(UTC) + timedelta(seconds=5))
        assert len(fired) == 1
        assert db.get(Reminder, r["id"]).enabled is False
    pending = client.get("/api/reminders/upcoming", headers=alice).json()["pending"]
    assert pending[0]["title"] == "Stretch"
    eid = pending[0]["id"]
    assert client.post(f"/api/reminders/events/{eid}/snooze", json={"minutes": 10}, headers=alice).status_code == 200
    with SessionLocal() as db:
        assert svc.fire_due(db, datetime.now(UTC) + timedelta(minutes=5)) == []
        assert len(svc.fire_due(db, datetime.now(UTC) + timedelta(minutes=11))) == 1
    new = client.get("/api/reminders/upcoming", headers=alice).json()["pending"][0]
    client.post(f"/api/reminders/events/{new['id']}/dismiss", headers=alice)
    assert client.get("/api/reminders/history", headers=alice).json()[0]["status"] == "dismissed"


def test_reminder_requires_exactly_one_rule(client, alice):
    assert client.post("/api/reminders", json={"title": "x"}, headers=alice).status_code == 422
    assert client.post("/api/reminders", json={"title": "x", "time_of_day": "09:00", "every_minutes": 60},
                       headers=alice).status_code == 422


def test_derived_reminders_for_deadlines_and_followups(client, alice):
    due = (datetime.now(UTC) + timedelta(hours=3)).isoformat()
    client.post("/api/tasks", json={"title": "Submit form", "due_at": due}, headers=alice)
    tomorrow = (datetime.now(UTC) + timedelta(days=2)).date().isoformat()
    client.post("/api/career", json={"company": "Acme", "role": "Eng", "next_follow_up": tomorrow}, headers=alice)
    with SessionLocal() as db:
        user = db.scalar(select(User))
        svc.sync_derived(db, user)
        svc.sync_derived(db, user)  # idempotent
        kinds = sorted(r.kind for r in db.scalars(select(Reminder)))
        assert kinds == ["deadline", "follow_up"]
        assert db.scalar(select(ReminderEvent)) is None

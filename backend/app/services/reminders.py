"""Reminder timing and firing. All time maths in the user's local zone; storage in UTC."""
import logging
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.db import utcnow
from app.core.timeutil import day_bounds, local_today, tz
from app.models import CareerApplication, Reminder, ReminderEvent, Task, User
from app.notifications.push import send_push
from app.schemas.settings import QuietHours
from app.services.user_settings import load_settings
from app.websocket.hub import hub

log = logging.getLogger("deskos.reminders")


def _hm(s: str) -> time:
    h, m = s.split(":")
    return time(int(h), int(m))


def in_quiet(t: time, q: QuietHours | None) -> bool:
    if not q:
        return False
    s, e = _hm(q.start), _hm(q.end)
    return s <= t < e if s <= e else (t >= s or t < e)


def defer_past_quiet(dt: datetime, tzname: str, q: QuietHours | None) -> datetime:
    """Move a fire time that lands in quiet hours to the moment quiet hours end."""
    local = dt.astimezone(tz(tzname))
    if not in_quiet(local.time(), q):
        return dt
    end = datetime.combine(local.date(), _hm(q.end), tzinfo=local.tzinfo)
    if end <= local:
        end += timedelta(days=1)
    return end.astimezone(dt.tzinfo)


def next_fire(r: Reminder, tzname: str, after: datetime) -> datetime | None:
    """Next fire strictly after `after`, ignoring quiet hours."""
    if r.fire_at is not None:
        return r.fire_at if r.fire_at > after else None
    z = tz(tzname)
    local_after = after.astimezone(z)
    days = r.weekdays or list(range(7))
    for offset in range(0, 8):
        d: date = local_after.date() + timedelta(days=offset)
        if d.weekday() not in days:
            continue
        if r.every_minutes:
            ws = datetime.combine(d, _hm(r.window_start or "08:00"), tzinfo=z)
            we = datetime.combine(d, _hm(r.window_end or "21:00"), tzinfo=z)
            t = ws
            while t <= we:
                if t > local_after:
                    return t.astimezone(after.tzinfo)
                t += timedelta(minutes=r.every_minutes)
        elif r.time_of_day:
            t = datetime.combine(d, _hm(r.time_of_day), tzinfo=z)
            if t > local_after:
                return t.astimezone(after.tzinfo)
    return None


def schedule(db: Session, r: Reminder, user: User, after: datetime | None = None) -> None:
    after = after or utcnow()
    q = load_settings(db, user).preferences.quiet_hours
    n = next_fire(r, user.timezone, after)
    r.next_fire_at = defer_past_quiet(n, user.timezone, q) if n else None


def _fire(db: Session, r: Reminder, user: User, now: datetime) -> ReminderEvent:
    ev = ReminderEvent(user_id=user.id, reminder_id=r.id, kind=r.kind, title=r.title, body=r.body, fired_at=now)
    db.add(ev)
    db.flush()
    payload = {"type": "reminder", "id": ev.id, "kind": r.kind, "title": r.title, "body": r.body, "sound": r.sound}
    hub.publish(user.id, payload)
    send_push(db, user.id, payload)
    return ev


def fire_due(db: Session, now: datetime | None = None) -> list[ReminderEvent]:
    now = now or utcnow()
    due = db.scalars(select(Reminder).where(Reminder.enabled.is_(True), (
        (Reminder.next_fire_at <= now) | (Reminder.snoozed_until <= now)))).all()
    fired = []
    for r in due:
        user = db.get(User, r.user_id)
        fired.append(_fire(db, r, user, now))
        if r.snoozed_until and r.snoozed_until <= now:
            r.snoozed_until = None
        if r.next_fire_at and r.next_fire_at <= now:
            schedule(db, r, user, now)
            if r.fire_at is not None:
                r.enabled = False  # one-shot done
        hub.invalidate(user.id, "reminders")
    db.commit()
    return fired


def snooze(db: Session, ev: ReminderEvent, minutes: int, now: datetime | None = None) -> None:
    now = now or utcnow()
    ev.status, ev.acted_at = "snoozed", now
    r = db.get(Reminder, ev.reminder_id) if ev.reminder_id else None
    if r:
        r.snoozed_until, r.enabled = now + timedelta(minutes=minutes), True
    db.commit()


def _derived(db: Session, user: User, key: str, kind: str, title: str, fire_at: datetime, now: datetime) -> None:
    if fire_at <= now:
        return
    r = db.scalar(select(Reminder).where(Reminder.user_id == user.id, Reminder.source_key == key))
    if r:
        return
    db.add(Reminder(user_id=user.id, kind=kind, title=title, fire_at=fire_at, next_fire_at=fire_at, source_key=key))


def sync_derived(db: Session, user: User, now: datetime | None = None) -> None:
    """Create one-shot reminders for deadlines, meetings and career follow-ups. Idempotent."""
    from app.services import calendar  # local import: calendar pulls in integrations

    now = now or utcnow()
    horizon = now + timedelta(hours=24)
    for t in db.scalars(select(Task).where(Task.user_id == user.id, Task.completed_at.is_(None),
                                           Task.due_at > now, Task.due_at <= horizon)):
        _derived(db, user, f"task:{t.id}:{t.due_at:%Y%m%d%H%M}", "deadline", f"Due soon: {t.title}",
                 t.due_at - timedelta(minutes=30), now)
    events, _ = calendar.events(db, user, now, horizon)
    for e in events:
        if not e.all_day:
            _derived(db, user, f"event:{e.id}:{e.start:%Y%m%d%H%M}"[:120], "meeting", e.title,
                     e.start - timedelta(minutes=10), now)
    today = local_today(user.timezone, now)
    start, _ = day_bounds(user.timezone, today)
    for c in db.scalars(select(CareerApplication).where(CareerApplication.user_id == user.id)):
        if c.next_follow_up and c.next_follow_up >= today:
            at = datetime.combine(c.next_follow_up, time(9, 0), tzinfo=tz(user.timezone))
            _derived(db, user, f"career:{c.id}:{c.next_follow_up}", "follow_up",
                     f"Follow up: {c.company} — {c.role}", at.astimezone(now.tzinfo), now)
        if c.interview_at and now < c.interview_at <= horizon:
            _derived(db, user, f"interview:{c.id}:{c.interview_at:%Y%m%d%H%M}", "meeting",
                     f"Interview: {c.company}", c.interview_at - timedelta(minutes=60), now)
    db.execute(delete(Reminder).where(Reminder.user_id == user.id, Reminder.source_key.is_not(None),
                                      Reminder.enabled.is_(False), Reminder.fire_at < start - timedelta(days=7)))
    db.commit()

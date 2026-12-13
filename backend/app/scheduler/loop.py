"""Backend scheduler. Runs inside the API process; the phone never schedules anything.

ponytail: single asyncio loop. If you run several API workers, run the scheduler in exactly one
(DESKOS_SCHEDULER=false on the others) or reminders fire once per worker.
"""
import asyncio
import logging
import time

from sqlalchemy import select

from app.core.db import SessionLocal
from app.integrations.calendar_base import CalendarError
from app.models import User
from app.services import reminders

log = logging.getLogger("deskos.scheduler")
TICK = 20
DERIVED_EVERY = 300


def _fire() -> None:
    with SessionLocal() as db:
        n = reminders.fire_due(db)
        if n:
            log.info("fired %d reminders", len(n))


def _sync_all() -> None:
    with SessionLocal() as db:
        for user in db.scalars(select(User)).all():
            try:
                reminders.sync_derived(db, user)
            except CalendarError as e:
                log.info("derived reminders partial for user %s: %s", user.id, e)
            except Exception:
                db.rollback()
                log.exception("derived reminder sync failed for user %s", user.id)


async def run() -> None:
    last_sync = 0.0
    while True:
        try:
            if time.monotonic() - last_sync > DERIVED_EVERY:
                await asyncio.to_thread(_sync_all)
                last_sync = time.monotonic()
            await asyncio.to_thread(_fire)
        except Exception:
            log.exception("scheduler tick failed")
        await asyncio.sleep(TICK)

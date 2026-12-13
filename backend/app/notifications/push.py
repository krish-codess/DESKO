"""Web Push (VAPID). Disabled unless VAPID keys are configured; WebSocket delivery works regardless.

Browsers and mobile OSes decide whether to show a push; delivery is best-effort, never guaranteed.
"""
import json
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import PushSubscription

log = logging.getLogger("deskos.push")


def enabled() -> bool:
    s = get_settings()
    return bool(s.vapid_public_key and s.vapid_private_key)


def send_push(db: Session, user_id: int, payload: dict) -> int:
    if not enabled():
        return 0
    from pywebpush import WebPushException, webpush

    s = get_settings()
    sent = 0
    for sub in db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id)).all():
        try:
            webpush(
                subscription_info={"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
                data=json.dumps(payload), vapid_private_key=s.vapid_private_key,
                vapid_claims={"sub": s.vapid_subject}, ttl=600,
            )
            sent += 1
        except WebPushException as e:
            status = getattr(e.response, "status_code", None)
            if status in (404, 410):  # subscription expired on the push service
                db.delete(sub)
            else:
                log.warning("push failed for user %s: %s", user_id, e)
    return sent

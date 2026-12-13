import json
import logging

from sqlalchemy.orm import Session

from app.models import AuditLog

log = logging.getLogger("deskos.audit")


def audit(db: Session, user_id: int | None, action: str, ip: str = "", **detail) -> None:
    """Record security-relevant actions. Never put secrets in `detail`."""
    db.add(AuditLog(user_id=user_id, action=action, ip=ip, detail=json.dumps(detail, default=str)))
    log.info("audit user=%s action=%s %s", user_id, action, detail)

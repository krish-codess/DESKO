"""Alfred: keep a routine spreadsheet on file and turn it into today's plan proposal.

Upload is the raw .xlsx body (no multipart dependency). /today returns items in the same shape as
/api/planning/parse, so the existing propose → approve flow does the rest; nothing is written here
except the spreadsheet itself.
"""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.ai import alfred
from app.core.audit import audit
from app.core.db import get_db, utcnow
from app.core.deps import client_ip, current_user
from app.core.ratelimit import limit
from app.core.timeutil import day_bounds, local_today, tz
from app.models import Playbook, User
from app.services import calendar

router = APIRouter(prefix="/api/alfred", tags=["alfred"])
MAX_UPLOAD = 5 * 1024 * 1024
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _summary(p: Playbook) -> dict:
    return {"filename": p.filename, "uploaded_at": p.uploaded_at,
            "tabs": [{"name": t["name"], "rows": len(t["rows"])} for t in p.tabs],
            "routine_days": [DAY_NAMES[d] for d in range(7) if alfred.routine_for(p.tabs, d)]}


@router.get("/playbook")
def get_playbook(user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Playbook, user.id)
    return _summary(p) if p else None


@router.put("/playbook", dependencies=[Depends(limit("alfred-upload", 20, 600))])
async def upload_playbook(request: Request, filename: str = Query(min_length=1, max_length=200),
                          user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not filename.lower().endswith(".xlsx"):
        raise HTTPException(400, "Upload an .xlsx spreadsheet (Excel, or Google Sheets → Download → .xlsx)")
    data = b""
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Spreadsheet is larger than 5 MB")
    try:
        tabs = alfred.read_xlsx(data)
    except alfred.BadWorkbook as e:
        raise HTTPException(400, str(e))
    p = db.get(Playbook, user.id) or Playbook(user_id=user.id)
    p.filename, p.tabs, p.uploaded_at = filename, tabs, utcnow()
    db.add(p)
    audit(db, user.id, "playbook_uploaded", client_ip(request), filename=filename, tabs=len(tabs))
    db.commit()
    return _summary(p)


@router.delete("/playbook", status_code=204)
def delete_playbook(request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Playbook, user.id)
    if p:
        db.delete(p)
        audit(db, user.id, "playbook_deleted", client_ip(request))
        db.commit()


@router.post("/today", dependencies=[Depends(limit("ai-parse", 30, 600))])
def today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = db.get(Playbook, user.id)
    if not p:
        raise HTTPException(404, "Upload a routine spreadsheet first")
    z = tz(user.timezone)
    day = local_today(user.timezone)
    start, end = day_bounds(user.timezone, day)
    now = utcnow().astimezone(z)
    now_min = now.hour * 60 + now.minute
    events, warnings = calendar.events(db, user, start, end)
    hm = lambda d: f"{d.hour:02d}:{d.minute:02d}"  # noqa: E731
    cal = [(e.title, hm(max(e.start, start).astimezone(z)),
            "24:00" if e.end >= end else hm(e.end.astimezone(z)))
           for e in events if not e.all_day]
    # Blocks that already ended aren't worth planning.
    blocks = [b for b in alfred.routine_for(p.tabs, day.weekday())
              if alfred.to_min(b.start) + b.minutes > now_min]
    label = f"{DAY_NAMES[day.weekday()]} {day.isoformat()}"
    items, note, source, warning = alfred.advise(label, hm(now), alfred.as_items(blocks), cal, p.tabs)
    return {"items": [i.model_dump() for i in items], "note": note, "source": source, "warning": warning,
            "day": DAY_NAMES[day.weekday()], "calendar_warnings": warnings}

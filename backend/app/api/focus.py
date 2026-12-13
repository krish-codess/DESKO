from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_user
from app.models import User
from app.schemas.productivity import FocusStart, FocusState
from app.services import focus
from app.websocket.hub import hub

router = APIRouter(prefix="/api/focus", tags=["focus"])


def _changed(user: User, st: FocusState) -> FocusState:
    hub.invalidate(user.id, "focus", "progress")
    return st


@router.get("", response_model=FocusState)
def get_state(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return focus.state(db, user)


@router.post("/start", response_model=FocusState)
def start(body: FocusStart, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _changed(user, focus.start(db, user, body.kind, body.minutes, body.task_id))


@router.post("/pause", response_model=FocusState)
def pause(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _changed(user, focus.pause(db, user))


@router.post("/resume", response_model=FocusState)
def resume(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _changed(user, focus.resume(db, user))


@router.post("/reset", response_model=FocusState)
def reset(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _changed(user, focus.reset(db, user))

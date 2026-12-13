from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_user
from app.models import Note, Task, User
from app.repositories.scoped import owned, scoped
from app.schemas.productivity import NoteIn, NoteOut
from app.websocket.hub import hub

router = APIRouter(prefix="/api/notes", tags=["notes"])


@router.get("", response_model=list[NoteOut])
def list_notes(limit: int = 30, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return db.scalars(scoped(Note, user).order_by(Note.created_at.desc()).limit(min(max(limit, 1), 200))).all()


@router.post("", response_model=NoteOut, status_code=201)
def create(body: NoteIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    n = Note(user_id=user.id, text=body.text.strip(), category=body.category.strip().lower())
    db.add(n)
    db.commit()
    hub.invalidate(user.id, "notes")
    return n


@router.delete("/{note_id}", status_code=204)
def remove(note_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, Note, note_id, user))
    db.commit()
    hub.invalidate(user.id, "notes")


class ToTask(BaseModel):
    priority: int = Field(default=2, ge=1, le=3)


@router.post("/{note_id}/to-task", response_model=NoteOut)
def to_task(note_id: int, body: ToTask, user: User = Depends(current_user), db: Session = Depends(get_db)):
    n = owned(db, Note, note_id, user)
    if not n.task_id:
        t = Task(user_id=user.id, title=n.text[:300], priority=body.priority)
        db.add(t)
        db.flush()
        n.task_id = t.id
        db.commit()
    hub.invalidate(user.id, "notes", "tasks")
    return n

from fastapi import APIRouter, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.db import get_db, utcnow
from app.core.deps import current_user
from app.core.timeutil import day_bounds, local_today
from app.models import Task, User
from app.repositories.scoped import apply_patch, owned, scoped
from app.schemas.productivity import TaskIn, TaskOut, TaskPatch, TaskSummary
from app.websocket.hub import hub

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def _out(t: Task) -> TaskOut:
    o = TaskOut.model_validate(t)
    o.overdue = bool(t.due_at and not t.completed_at and t.due_at < utcnow())
    return o


def today_tasks(db: Session, user: User) -> TaskSummary:
    start, end = day_bounds(user.timezone, local_today(user.timezone))
    rows = db.scalars(scoped(Task, user).where(or_(
        Task.completed_at.is_(None),
        Task.completed_at >= start,
    ))).all()
    visible = [t for t in rows if t.completed_at or t.is_today or (t.due_at and t.due_at < end)
               or (t.scheduled_start and start <= t.scheduled_start < end)]
    visible.sort(key=lambda t: (t.completed_at is not None, t.priority,
                                t.scheduled_start or t.due_at or t.created_at))
    out = [_out(t) for t in visible]
    return TaskSummary(tasks=out, completed_today=sum(1 for t in visible if t.completed_at),
                       pending=sum(1 for t in visible if not t.completed_at),
                       overdue=sum(1 for t in out if t.overdue))


@router.get("/today", response_model=TaskSummary)
def get_today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return today_tasks(db, user)


@router.get("", response_model=list[TaskOut])
def list_tasks(include_completed: bool = False, user: User = Depends(current_user), db: Session = Depends(get_db)):
    q = scoped(Task, user)
    if not include_completed:
        q = q.where(Task.completed_at.is_(None))
    return [_out(t) for t in db.scalars(q.order_by(Task.priority, Task.created_at)).all()]


@router.post("", response_model=TaskOut, status_code=201)
def create_task(body: TaskIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    t = Task(user_id=user.id, **body.model_dump())
    db.add(t)
    db.commit()
    hub.invalidate(user.id, "tasks")
    return _out(t)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(task_id: int, body: TaskPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    t = owned(db, Task, task_id, user)
    patch = body.model_dump(exclude_unset=True)
    if "completed" in patch:
        t.completed_at = utcnow() if patch.pop("completed") else None
    apply_patch(t, patch)
    db.commit()
    hub.invalidate(user.id, "tasks", "progress")
    return _out(t)


@router.delete("/{task_id}", status_code=204)
def delete_task(task_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, Task, task_id, user))
    db.commit()
    hub.invalidate(user.id, "tasks")

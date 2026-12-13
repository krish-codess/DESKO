"""Daily progress and evening review — computed from data already stored, nothing extra tracked."""
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.health import meals_on, plan_for, water_between
from app.core.db import get_db
from app.core.deps import current_user
from app.core.timeutil import day_bounds, local_today
from app.models import Task, User, WorkoutLog
from app.repositories.scoped import scoped
from app.services import calendar
from app.services.focus import focus_seconds_between
from app.services.user_settings import load_settings

router = APIRouter(prefix="/api/progress", tags=["progress"])


@router.get("/today")
def today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    day = local_today(user.timezone)
    start, end = day_bounds(user.timezone, day)
    h = load_settings(db, user).health
    tasks = db.scalars(scoped(Task, user)).all()
    done = [t for t in tasks if t.completed_at and start <= t.completed_at < end]
    open_today = [t for t in tasks if not t.completed_at and (t.is_today or (t.due_at and t.due_at < end))]
    meals = meals_on(db, user, day)
    workout_done = db.scalar(scoped(WorkoutLog, user).where(WorkoutLog.day == day)) is not None
    water = water_between(db, user, start, end)
    protein = sum(m.protein_g or 0 for m in meals if m.eaten_at)
    return {
        "date": day,
        "tasks": {"done": len(done), "open": len(open_today),
                  "incomplete": [{"id": t.id, "title": t.title} for t in open_today[:8]]},
        "focus_minutes": focus_seconds_between(db, user, start, end) // 60,
        "workout": {"planned": plan_for(db, user, day) is not None, "done": workout_done},
        "water": {"ml": water, "target_ml": h.water_target_ml},
        "protein": {"g": protein, "target_g": h.protein_target_g},
        "meals": {"eaten": sum(1 for m in meals if m.eaten_at), "planned": len(meals)},
    }


@router.get("/tomorrow")
def tomorrow(user: User = Depends(current_user), db: Session = Depends(get_db)):
    day = local_today(user.timezone) + timedelta(days=1)
    start, end = day_bounds(user.timezone, day)
    events, warnings = calendar.events(db, user, start, end)
    plan = plan_for(db, user, day)
    return {"date": day, "events": [e.model_dump() for e in events], "warnings": warnings,
            "workout": plan.name if plan else None}

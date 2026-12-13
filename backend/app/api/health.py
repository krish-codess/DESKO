"""Hydration, nutrition and workouts. Manual tracking only: no wearable data is assumed or invented."""
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.db import get_db, utcnow
from app.core.deps import current_user
from app.core.timeutil import day_bounds, local_today
from app.models import Meal, User, WaterEntry, WorkoutLog, WorkoutPlan
from app.repositories.scoped import apply_patch, owned, scoped
from app.services.user_settings import load_settings
from app.websocket.hub import hub

router = APIRouter(prefix="/api", tags=["health"])


# --- hydration ---------------------------------------------------------------
class WaterIn(BaseModel):
    amount_ml: int = Field(ge=10, le=3000)


def water_between(db: Session, user: User, start: datetime, end: datetime) -> int:
    return db.scalar(scoped(WaterEntry, user).with_only_columns(func.coalesce(func.sum(WaterEntry.amount_ml), 0))
                     .where(WaterEntry.at >= start, WaterEntry.at < end)) or 0


@router.get("/hydration/today")
def hydration_today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    h = load_settings(db, user).health
    today = local_today(user.timezone)
    start, end = day_bounds(user.timezone, today)
    entries = db.scalars(scoped(WaterEntry, user).where(WaterEntry.at >= start, WaterEntry.at < end)
                         .order_by(WaterEntry.at.desc())).all()
    consumed = sum(e.amount_ml for e in entries)
    history = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        history.append({"date": d.isoformat(), "ml": water_between(db, user, *day_bounds(user.timezone, d))})
    return {"target_ml": h.water_target_ml, "consumed_ml": consumed, "step_ml": h.water_step_ml,
            "remaining_ml": max(0, h.water_target_ml - consumed) if h.water_target_ml else None,
            "entries": [{"id": e.id, "amount_ml": e.amount_ml, "at": e.at} for e in entries], "history": history}


@router.post("/hydration", status_code=201)
def add_water(body: WaterIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    e = WaterEntry(user_id=user.id, amount_ml=body.amount_ml, at=utcnow())
    db.add(e)
    db.commit()
    hub.invalidate(user.id, "hydration", "progress")
    return {"id": e.id}


@router.delete("/hydration/{entry_id}", status_code=204)
def undo_water(entry_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, WaterEntry, entry_id, user))
    db.commit()
    hub.invalidate(user.id, "hydration", "progress")


# --- meals -------------------------------------------------------------------
HHMM = r"^(([01]\d|2[0-3]):[0-5]\d)?$"


class MealIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    planned_time: str = Field(default="", pattern=HHMM)
    protein_g: float | None = Field(default=None, ge=0, le=500)
    calories: int | None = Field(default=None, ge=0, le=10000)
    day: date | None = None


class MealPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    planned_time: str | None = Field(default=None, pattern=HHMM)
    protein_g: float | None = Field(default=None, ge=0, le=500)
    calories: int | None = Field(default=None, ge=0, le=10000)
    eaten: bool | None = None


def _meal(m: Meal) -> dict:
    return {"id": m.id, "name": m.name, "planned_time": m.planned_time, "protein_g": m.protein_g,
            "calories": m.calories, "eaten_at": m.eaten_at, "day": m.day}


def meals_on(db: Session, user: User, day: date) -> list[Meal]:
    return db.scalars(scoped(Meal, user).where(Meal.day == day).order_by(Meal.planned_time, Meal.id)).all()


@router.get("/meals/today")
def meals_today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    h = load_settings(db, user).health
    meals = meals_on(db, user, local_today(user.timezone))
    eaten = [m for m in meals if m.eaten_at]
    return {
        "meals": [_meal(m) for m in meals],
        "protein_target_g": h.protein_target_g,
        "protein_g": sum(m.protein_g or 0 for m in eaten),
        "track_calories": h.track_calories,
        "calorie_target": h.calorie_target if h.track_calories else None,
        "calories": sum(m.calories or 0 for m in eaten) if h.track_calories else None,
        "dietary_notes": h.dietary_notes,
    }


@router.post("/meals", status_code=201)
def add_meal(body: MealIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    data = body.model_dump()
    data["day"] = data["day"] or local_today(user.timezone)
    m = Meal(user_id=user.id, **data)
    db.add(m)
    db.commit()
    hub.invalidate(user.id, "meals")
    return _meal(m)


@router.patch("/meals/{meal_id}")
def patch_meal(meal_id: int, body: MealPatch, user: User = Depends(current_user), db: Session = Depends(get_db)):
    m = owned(db, Meal, meal_id, user)
    patch = body.model_dump(exclude_unset=True)
    if "eaten" in patch:
        m.eaten_at = utcnow() if patch.pop("eaten") else None
    apply_patch(m, patch)
    db.commit()
    hub.invalidate(user.id, "meals", "progress")
    return _meal(m)


@router.delete("/meals/{meal_id}", status_code=204)
def delete_meal(meal_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, Meal, meal_id, user))
    db.commit()
    hub.invalidate(user.id, "meals")


@router.post("/meals/repeat-yesterday")
def repeat_yesterday(user: User = Depends(current_user), db: Session = Depends(get_db)):
    today = local_today(user.timezone)
    if meals_on(db, user, today):
        raise HTTPException(409, "Today already has planned meals")
    for m in meals_on(db, user, today - timedelta(days=1)):
        db.add(Meal(user_id=user.id, day=today, name=m.name, planned_time=m.planned_time,
                    protein_g=m.protein_g, calories=m.calories))
    db.commit()
    hub.invalidate(user.id, "meals")
    return meals_today(user, db)


# --- workouts ----------------------------------------------------------------
class Exercise(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    sets: int | None = Field(default=None, ge=1, le=50)
    reps: str = Field(default="", max_length=20)  # "10", "8-12", "30s"
    minutes: int | None = Field(default=None, ge=1, le=300)


class PlanIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    weekdays: list[int] = Field(default_factory=list, max_length=7)
    exercises: list[Exercise] = Field(default_factory=list, max_length=40)
    est_minutes: int = Field(default=45, ge=5, le=600)


class CompleteIn(BaseModel):
    plan_id: int | None = None
    name: str | None = Field(default=None, max_length=120)


def _plan(p: WorkoutPlan) -> dict:
    return {"id": p.id, "name": p.name, "weekdays": p.weekdays, "exercises": p.exercises, "est_minutes": p.est_minutes}


def plan_for(db: Session, user: User, day: date) -> WorkoutPlan | None:
    plans = db.scalars(scoped(WorkoutPlan, user).order_by(WorkoutPlan.id)).all()
    return next((p for p in plans if day.weekday() in (p.weekdays or [])), None) or \
        next((p for p in plans if not p.weekdays), None)


@router.get("/workouts/plans")
def list_plans(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [_plan(p) for p in db.scalars(scoped(WorkoutPlan, user).order_by(WorkoutPlan.id))]


@router.post("/workouts/plans", status_code=201)
def create_plan(body: PlanIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if any(d < 0 or d > 6 for d in body.weekdays):
        raise HTTPException(422, "weekdays must be 0 (Mon) … 6 (Sun)")
    p = WorkoutPlan(user_id=user.id, **body.model_dump(mode="json"))
    db.add(p)
    db.commit()
    hub.invalidate(user.id, "workouts")
    return _plan(p)


@router.put("/workouts/plans/{plan_id}")
def update_plan(plan_id: int, body: PlanIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = owned(db, WorkoutPlan, plan_id, user)
    apply_patch(p, body.model_dump(mode="json"))
    db.commit()
    hub.invalidate(user.id, "workouts")
    return _plan(p)


@router.delete("/workouts/plans/{plan_id}", status_code=204)
def delete_plan(plan_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, WorkoutPlan, plan_id, user))
    db.commit()
    hub.invalidate(user.id, "workouts")


@router.get("/workouts/today")
def workout_today(user: User = Depends(current_user), db: Session = Depends(get_db)):
    today = local_today(user.timezone)
    plan = plan_for(db, user, today)
    logs = db.scalars(scoped(WorkoutLog, user).where(WorkoutLog.day >= today - timedelta(days=27))
                      .order_by(WorkoutLog.day.desc())).all()
    today_log = next((l for l in logs if l.day == today), None)
    week_start = today - timedelta(days=today.weekday())
    return {
        "plan": _plan(plan) if plan else None,
        "completed": today_log is not None,
        "log_id": today_log.id if today_log else None,
        "this_week": len({l.day for l in logs if l.day >= week_start}),
        "history": [{"day": l.day, "name": l.name} for l in logs[:14]],
    }


@router.post("/workouts/complete", status_code=201)
def complete_workout(body: CompleteIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    plan = owned(db, WorkoutPlan, body.plan_id, user) if body.plan_id else None
    name = body.name or (plan.name if plan else "Workout")
    log = WorkoutLog(user_id=user.id, plan_id=plan.id if plan else None, day=local_today(user.timezone), name=name)
    db.add(log)
    db.commit()
    hub.invalidate(user.id, "workouts", "progress")
    return {"id": log.id}


@router.delete("/workouts/logs/{log_id}", status_code=204)
def undo_workout(log_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(owned(db, WorkoutLog, log_id, user))
    db.commit()
    hub.invalidate(user.id, "workouts", "progress")



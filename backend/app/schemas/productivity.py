from datetime import datetime

from pydantic import BaseModel, Field


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    notes: str = Field(default="", max_length=5000)
    priority: int = Field(default=2, ge=1, le=3)
    due_at: datetime | None = None
    scheduled_start: datetime | None = None
    duration_min: int | None = Field(default=None, ge=1, le=24 * 60)
    is_today: bool = True


class TaskPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    notes: str | None = Field(default=None, max_length=5000)
    priority: int | None = Field(default=None, ge=1, le=3)
    due_at: datetime | None = None
    scheduled_start: datetime | None = None
    duration_min: int | None = Field(default=None, ge=1, le=24 * 60)
    is_today: bool | None = None
    completed: bool | None = None


class TaskOut(BaseModel):
    id: int
    title: str
    notes: str
    priority: int
    due_at: datetime | None
    scheduled_start: datetime | None
    duration_min: int | None
    is_today: bool
    completed_at: datetime | None
    created_at: datetime
    overdue: bool = False

    model_config = {"from_attributes": True}


class TaskSummary(BaseModel):
    tasks: list[TaskOut]
    completed_today: int
    pending: int
    overdue: int


class FocusStart(BaseModel):
    kind: str = Field(default="focus", pattern="^(focus|break)$")
    minutes: int | None = Field(default=None, ge=1, le=240)
    task_id: int | None = None


class FocusState(BaseModel):
    id: int | None = None
    kind: str = "focus"
    state: str = "idle"  # idle | running | paused
    planned_seconds: int = 0
    elapsed_seconds: int = 0
    task_title: str | None = None
    task_id: int | None = None
    server_time: datetime
    completed_today: int = 0
    focus_seconds_today: int = 0
    focus_minutes: int = 25
    break_minutes: int = 5


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    category: str = Field(default="", max_length=40)


class NoteOut(BaseModel):
    id: int
    text: str
    category: str
    task_id: int | None
    created_at: datetime
    model_config = {"from_attributes": True}


class EventOut(BaseModel):
    id: str
    title: str
    start: datetime
    end: datetime
    all_day: bool = False
    location: str = ""
    calendar: str = ""
    provider: str = "local"


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    start: datetime
    end: datetime
    location: str = Field(default="", max_length=300)

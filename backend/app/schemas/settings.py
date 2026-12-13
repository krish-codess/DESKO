"""User settings documents. Slide IDs are owned by the frontend registry; the backend only validates shape."""
from typing import Literal

from pydantic import BaseModel, Field

HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"
HEX = r"^#[0-9a-fA-F]{6}$"


class SlideEntry(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{1,40}$")
    enabled: bool = True
    duration: int = Field(default=15, ge=3, le=3600)


class ProfileConfig(BaseModel):
    slides: list[SlideEntry] = Field(default_factory=list, max_length=60)
    density: Literal["calm", "dense"] = "calm"


class ScheduleRule(BaseModel):
    start: str = Field(pattern=HHMM)
    end: str = Field(pattern=HHMM)
    profile: str = Field(max_length=40)


class CustomColors(BaseModel):
    bg: str = Field(default="#141416", pattern=HEX)
    fg: str = Field(default="#efede8", pattern=HEX)
    accent: str = Field(default="#9b8ec4", pattern=HEX)


class DisplayConfig(BaseModel):
    theme: Literal["midnight", "paper", "graphite", "plum", "custom"] = "midnight"
    custom_colors: CustomColors = Field(default_factory=CustomColors)
    active_profile: str = Field(default="ambient", max_length=40)
    auto_rotate: bool = True
    resume_after_seconds: int = Field(default=30, ge=5, le=3600)
    transition: Literal["fade", "slide", "none"] = "fade"
    profiles: dict[str, ProfileConfig] = Field(default_factory=dict)
    schedule: list[ScheduleRule] = Field(default_factory=list, max_length=24)


class Location(BaseModel):
    name: str = Field(max_length=120)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class QuietHours(BaseModel):
    start: str = Field(default="22:30", pattern=HHMM)
    end: str = Field(default="07:00", pattern=HHMM)


class Preferences(BaseModel):
    clock_24h: bool = True
    show_seconds: bool = False
    units: Literal["metric", "imperial"] = "metric"
    location: Location | None = None
    workday_start: str = Field(default="09:00", pattern=HHMM)
    workday_end: str = Field(default="21:00", pattern=HHMM)
    focus_minutes: int = Field(default=25, ge=5, le=180)
    break_minutes: int = Field(default=5, ge=1, le=60)
    quiet_hours: QuietHours | None = Field(default_factory=QuietHours)


class HealthTargets(BaseModel):
    """No defaults that imply a health goal: targets stay null until the user sets them."""

    water_target_ml: int | None = Field(default=None, ge=250, le=10000)
    water_step_ml: int = Field(default=250, ge=50, le=1000)
    protein_target_g: int | None = Field(default=None, ge=1, le=500)
    track_calories: bool = False
    calorie_target: int | None = Field(default=None, ge=500, le=10000)
    dietary_notes: str = Field(default="", max_length=500)


class Privacy(BaseModel):
    track_active_apps: bool = False
    store_window_titles: bool = False


class SettingsDoc(BaseModel):
    display: DisplayConfig = Field(default_factory=DisplayConfig)
    preferences: Preferences = Field(default_factory=Preferences)
    health: HealthTargets = Field(default_factory=HealthTargets)
    privacy: Privacy = Field(default_factory=Privacy)


class SettingsPatch(BaseModel):
    display: DisplayConfig | None = None
    preferences: Preferences | None = None
    health: HealthTargets | None = None
    privacy: Privacy | None = None

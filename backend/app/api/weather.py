import logging
import time

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_user
from app.integrations import weather
from app.models import User
from app.services.user_settings import load_settings

router = APIRouter(prefix="/api/weather", tags=["weather"])
log = logging.getLogger("deskos.weather")
_cache: dict[tuple, weather.Weather] = {}
TTL = 600


@router.get("", response_model=weather.Weather)
def current(user: User = Depends(current_user), db: Session = Depends(get_db)):
    prefs = load_settings(db, user).preferences
    if not prefs.location:
        raise HTTPException(409, "No location configured")
    loc = prefs.location
    key = (round(loc.lat, 2), round(loc.lon, 2), prefs.units)
    hit = _cache.get(key)
    if hit and time.time() - hit.fetched_at < TTL:
        return hit.model_copy(update={"location": loc.name})
    try:
        w = weather.provider.current(loc.lat, loc.lon, loc.name, prefs.units)
    except (httpx.HTTPError, KeyError, ValueError) as e:
        log.warning("weather fetch failed: %s", e)
        if hit:  # serve stale rather than nothing; fetched_at tells the client how old it is
            return hit
        raise HTTPException(502, "Weather provider unavailable")
    _cache[key] = w
    return w


@router.get("/geocode", response_model=list[weather.Place])
def geocode(q: str = Query(min_length=2, max_length=100), _: User = Depends(current_user)):
    try:
        return weather.provider.geocode(q)
    except httpx.HTTPError:
        raise HTTPException(502, "Geocoding unavailable")

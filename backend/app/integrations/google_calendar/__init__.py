"""Google Calendar over its REST API (OAuth 2.0 web-server flow, offline access, encrypted token storage)."""
import json
import time
from datetime import datetime, timezone
from urllib.parse import quote, urlencode

import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decrypt, encrypt
from app.integrations import http
from app.integrations.calendar_base import CalendarError
from app.models import Integration
from app.schemas.productivity import EventIn, EventOut

PROVIDER = "google_calendar"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
API = "https://www.googleapis.com/calendar/v3"
SCOPES = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly"


def configured() -> bool:
    s = get_settings()
    return bool(s.google_client_id and s.google_client_secret)


def redirect_uri() -> str:
    return f"{get_settings().public_url}/api/integrations/google/callback"


def auth_url(state: str) -> str:
    return AUTH_URL + "?" + urlencode({
        "client_id": get_settings().google_client_id, "redirect_uri": redirect_uri(), "response_type": "code",
        "scope": SCOPES, "access_type": "offline", "prompt": "consent", "include_granted_scopes": "true",
        "state": state,
    })


def _store(row: Integration, tokens: dict) -> None:
    old = json.loads(decrypt(row.secret) or "{}") if row.secret else {}
    merged = {
        "access_token": tokens["access_token"],
        "refresh_token": tokens.get("refresh_token") or old.get("refresh_token"),
        "expires_at": time.time() + int(tokens.get("expires_in", 3600)),
    }
    row.secret = encrypt(json.dumps(merged))


def exchange_code(code: str) -> dict:
    s = get_settings()
    with http.client() as c:
        r = c.post(TOKEN_URL, data={"code": code, "client_id": s.google_client_id,
                                    "client_secret": s.google_client_secret, "redirect_uri": redirect_uri(),
                                    "grant_type": "authorization_code"})
    if r.status_code != 200:
        raise CalendarError("Google rejected the authorization code")
    return r.json()


def save_tokens(row: Integration, tokens: dict) -> None:
    _store(row, tokens)
    row.status = "connected"


def revoke(row: Integration) -> None:
    tok = json.loads(decrypt(row.secret) or "{}")
    t = tok.get("refresh_token") or tok.get("access_token")
    if t:
        try:
            with http.client() as c:
                c.post(REVOKE_URL, data={"token": t})
        except httpx.HTTPError:
            pass  # local deletion still happens; user can also revoke at myaccount.google.com


def _parse_time(v: dict) -> tuple[datetime, bool]:
    if "dateTime" in v:
        return datetime.fromisoformat(v["dateTime"].replace("Z", "+00:00")).astimezone(timezone.utc), False
    return datetime.fromisoformat(v["date"]).replace(tzinfo=timezone.utc), True


class GoogleCalendar:
    name = "google"

    def __init__(self, db: Session, row: Integration):
        self.db, self.row = db, row

    # --- auth -------------------------------------------------------------
    def _token(self) -> str:
        tok = json.loads(decrypt(self.row.secret) or "{}")
        if not tok:
            raise CalendarError("Google Calendar credentials unreadable", needs_reconnect=True)
        if tok["expires_at"] > time.time() + 60:
            return tok["access_token"]
        if not tok.get("refresh_token"):
            self._lost()
        s = get_settings()
        with http.client() as c:
            r = c.post(TOKEN_URL, data={"client_id": s.google_client_id, "client_secret": s.google_client_secret,
                                        "refresh_token": tok["refresh_token"], "grant_type": "refresh_token"})
        if r.status_code in (400, 401):  # invalid_grant: user revoked access or token expired
            self._lost()
        if r.status_code != 200:
            raise CalendarError("Google token refresh failed")
        _store(self.row, r.json())
        self.db.commit()
        return json.loads(decrypt(self.row.secret))["access_token"]

    def _lost(self):
        self.row.status = "revoked"
        self.db.commit()
        raise CalendarError("Google Calendar access was revoked. Reconnect in Settings.", needs_reconnect=True)

    def _req(self, method: str, path: str, **kw) -> httpx.Response:
        try:
            with http.client() as c:
                r = c.request(method, API + path, headers={"Authorization": f"Bearer {self._token()}"}, **kw)
        except httpx.HTTPError as e:
            raise CalendarError(f"Google Calendar unreachable: {e}")
        if r.status_code == 401:
            self._lost()
        if r.status_code >= 400 and not (method == "DELETE" and r.status_code == 410):
            raise CalendarError(f"Google Calendar error {r.status_code}")
        return r

    # --- provider ---------------------------------------------------------
    def calendars(self) -> list[dict]:
        items = self._req("GET", "/users/me/calendarList").json().get("items", [])
        return [{"id": i["id"], "name": i.get("summaryOverride") or i.get("summary", i["id"]),
                 "primary": i.get("primary", False)} for i in items]

    def _calendar_ids(self) -> list[str]:
        return self.row.meta.get("calendars") or ["primary"]

    def list_events(self, start: datetime, end: datetime) -> list[EventOut]:
        out = []
        for cal in self._calendar_ids():
            r = self._req("GET", f"/calendars/{quote(cal, safe='')}/events", params={
                "timeMin": start.isoformat(), "timeMax": end.isoformat(), "singleEvents": "true",
                "orderBy": "startTime", "maxResults": 250,
            })
            for e in r.json().get("items", []):
                if e.get("status") == "cancelled" or "start" not in e:
                    continue
                s, all_day = _parse_time(e["start"])
                en, _ = _parse_time(e["end"])
                out.append(EventOut(id=f"google:{cal}:{e['id']}", title=e.get("summary", "(busy)"), start=s, end=en,
                                    all_day=all_day, location=e.get("location", ""), calendar=cal, provider="google"))
        return sorted(out, key=lambda e: e.start)

    def _body(self, event: EventIn) -> dict:
        return {"summary": event.title, "location": event.location,
                "start": {"dateTime": event.start.isoformat()}, "end": {"dateTime": event.end.isoformat()}}

    def _split(self, event_id: str) -> tuple[str, str]:
        _, cal, eid = event_id.split(":", 2)
        return quote(cal, safe=""), quote(eid, safe="")

    def create_event(self, event: EventIn) -> EventOut:
        e = self._req("POST", "/calendars/primary/events", json=self._body(event)).json()
        return EventOut(id=f"google:primary:{e['id']}", title=event.title, start=event.start, end=event.end,
                        location=event.location, calendar="primary", provider="google")

    def update_event(self, event_id: str, event: EventIn) -> EventOut:
        cal, eid = self._split(event_id)
        self._req("PATCH", f"/calendars/{cal}/events/{eid}", json=self._body(event))
        return EventOut(id=event_id, title=event.title, start=event.start, end=event.end, location=event.location,
                        calendar=cal, provider="google")

    def delete_event(self, event_id: str) -> None:
        cal, eid = self._split(event_id)
        self._req("DELETE", f"/calendars/{cal}/events/{eid}")

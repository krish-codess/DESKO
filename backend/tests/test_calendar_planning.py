import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import decrypt
from app.integrations import google_calendar, http
from app.models import Integration, User
from app.services.scheduling import PlanItem, free_slots, propose

UTC = timezone.utc


def test_free_slots_and_propose():
    d = datetime(2026, 3, 2, tzinfo=UTC)
    h = lambda x: d + timedelta(hours=x)  # noqa: E731
    busy = [(h(10), h(11)), (h(10.5), h(12)), (h(14), h(15))]
    assert free_slots(busy, h(9), h(17)) == [(h(9), h(10)), (h(12), h(14)), (h(15), h(17))]
    placed = propose([PlanItem("Assignment", 120, 1), PlanItem("Meeting", 60, fixed_start=h(16)),
                      PlanItem("Gym", 60), PlanItem("Huge", 600)], busy, h(9), h(20))
    by = {p.title: p for p in placed}
    assert by["Meeting"].start == h(16) and by["Meeting"].fixed
    # 12:10–13:50 is too short for 2h once 10-min buffers apply; first fit is after the meeting
    assert by["Assignment"].start == h(17) + timedelta(minutes=10)
    assert by["Gym"].start == h(12) + timedelta(minutes=10)
    assert by["Huge"].start is None and by["Huge"].conflict


def _google(monkeypatch, alice_id: int, handler, expired=False):
    s = get_settings()
    monkeypatch.setattr(s, "google_client_id", "cid")
    monkeypatch.setattr(s, "google_client_secret", "secret")
    http.set_transport(httpx.MockTransport(handler))
    with SessionLocal() as db:
        row = Integration(user_id=alice_id, provider=google_calendar.PROVIDER, meta={})
        google_calendar.save_tokens(row, {"access_token": "old", "refresh_token": "r1",
                                          "expires_in": -100 if expired else 3600})
        db.add(row)
        db.commit()


def _uid(client, h):
    return client.get("/api/auth/me", headers=h).json()["id"]


def test_google_events_with_token_refresh(client, alice, monkeypatch):
    now = datetime.now(UTC).replace(microsecond=0)
    seen = []

    def handler(req: httpx.Request):
        seen.append(req.url.path)
        if req.url.path == "/token":
            assert b"grant_type=refresh_token" in req.content
            return httpx.Response(200, json={"access_token": "fresh", "expires_in": 3600})
        assert req.headers["Authorization"] == "Bearer fresh"
        return httpx.Response(200, json={"items": [
            {"id": "e1", "summary": "Standup", "start": {"dateTime": now.isoformat()},
             "end": {"dateTime": (now + timedelta(minutes=15)).isoformat()}},
            {"id": "e2", "status": "cancelled", "start": {"dateTime": now.isoformat()}, "end": {}}]})

    _google(monkeypatch, _uid(client, alice), handler, expired=True)
    r = client.get("/api/agenda/today", headers=alice).json()
    assert [e["title"] for e in r["events"]] == ["Standup"] and r["google_connected"]
    assert seen[0] == "/token"
    with SessionLocal() as db:
        tok = json.loads(decrypt(db.scalar(select(Integration)).secret))
        assert tok["access_token"] == "fresh" and tok["refresh_token"] == "r1"  # refresh token kept


def test_google_revoked_shows_reconnect_warning(client, alice, monkeypatch):
    def handler(req):
        return httpx.Response(400, json={"error": "invalid_grant"})

    _google(monkeypatch, _uid(client, alice), handler, expired=True)
    r = client.get("/api/agenda/today", headers=alice).json()
    assert r["events"] == [] and r["warnings"][0]["needs_reconnect"] and not r["google_connected"]
    with SessionLocal() as db:
        assert db.scalar(select(Integration)).status == "revoked"


def test_google_not_configured(client, alice):
    assert client.get("/api/integrations/google/connect", headers=alice).status_code == 503


def test_oauth_state_is_signed(client, alice, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")
    monkeypatch.setattr(get_settings(), "google_client_secret", "s")
    url = client.get("/api/integrations/google/connect", headers=alice).json()["url"]
    assert "access_type=offline" in url
    r = client.get("/api/integrations/google/callback", params={"state": "1:1.forged", "code": "c"},
                   follow_redirects=False)
    assert r.status_code == 400


def test_local_events_and_confirmed_delete(client, alice):
    start = datetime.now(UTC) + timedelta(hours=1)
    ev = client.post("/api/agenda/events", json={"title": "Dentist", "start": start.isoformat(),
                                                  "end": (start + timedelta(hours=1)).isoformat()},
                     headers=alice).json()
    assert ev["provider"] == "local"
    assert client.delete(f"/api/agenda/events/{ev['id']}", headers=alice).status_code == 400
    assert client.delete(f"/api/agenda/events/{ev['id']}?confirm=true", headers=alice).status_code == 204


def test_planning_parse_propose_approve(client, alice):
    client.patch("/api/settings", json={"preferences": {"workday_start": "00:00", "workday_end": "23:59"}},
                 headers=alice)
    items = client.post("/api/planning/parse", json={"text": "finish assignment for 2 hours and call mom"},
                        headers=alice).json()
    assert items["source"] == "rules" and len(items["items"]) == 2
    prop = client.post("/api/planning/propose", json={"items": items["items"]}, headers=alice).json()
    assert "proposal" in prop
    # Nothing has been written before approval
    assert client.get("/api/tasks", headers=alice).json() == []
    start = datetime.now(UTC) + timedelta(hours=1)
    body = {"items": [{"title": "Assignment", "start": start.isoformat(),
                       "end": (start + timedelta(hours=2)).isoformat(), "create_event": True},
                      {"title": "Call mom", "start": None, "end": None}]}
    r = client.post("/api/planning/approve", json=body, headers=alice).json()
    assert r == {"tasks": 2, "events": 1, "errors": []}
    assert len(client.get("/api/tasks", headers=alice).json()) == 2


@pytest.mark.parametrize("text,expect", [
    ("gym at 7am", ("Gym", "07:00")),
    ("urgent: email the landlord by 3pm", ("Email the landlord", None)),
])
def test_rule_parser_cases(text, expect):
    from app.ai.parser import rule_parse
    item = rule_parse(text)[0]
    assert item.title.lower().endswith(expect[0].lower()) and item.fixed_time == expect[1]


def test_ai_failure_falls_back_to_rules(monkeypatch):
    from app.ai import parser
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "sk-test")
    monkeypatch.setattr(parser, "claude_parse", lambda t: (_ for _ in ()).throw(RuntimeError("down")))
    items, source, warn = parser.parse("read a book")
    assert source == "rules" and warn and items[0].title == "Read a book"

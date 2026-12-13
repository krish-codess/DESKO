from datetime import datetime, timedelta, timezone

from app.services import focus as focus_svc


def test_task_crud_and_today_summary(client, alice):
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    a = client.post("/api/tasks", json={"title": "Write report", "priority": 1, "due_at": past}, headers=alice).json()
    client.post("/api/tasks", json={"title": "Later", "is_today": False}, headers=alice)
    s = client.get("/api/tasks/today", headers=alice).json()
    assert [t["title"] for t in s["tasks"]] == ["Write report"]
    assert s["overdue"] == 1 and s["pending"] == 1
    client.patch(f"/api/tasks/{a['id']}", json={"completed": True}, headers=alice)
    s = client.get("/api/tasks/today", headers=alice).json()
    assert s["completed_today"] == 1 and s["overdue"] == 0
    client.patch(f"/api/tasks/{a['id']}", json={"completed": False}, headers=alice)
    assert client.get("/api/tasks/today", headers=alice).json()["pending"] == 1
    assert client.delete(f"/api/tasks/{a['id']}", headers=alice).status_code == 204


def test_task_validation(client, alice):
    assert client.post("/api/tasks", json={"title": ""}, headers=alice).status_code == 422
    assert client.post("/api/tasks", json={"title": "x", "priority": 9}, headers=alice).status_code == 422


def test_focus_lifecycle(client, alice, monkeypatch):
    t0 = datetime(2026, 1, 5, 10, 0, tzinfo=timezone.utc)
    clock = {"now": t0}
    monkeypatch.setattr(focus_svc, "utcnow", lambda: clock["now"])
    s = client.post("/api/focus/start", json={"minutes": 25}, headers=alice).json()
    assert s["state"] == "running" and s["planned_seconds"] == 1500
    clock["now"] = t0 + timedelta(minutes=10)
    s = client.post("/api/focus/pause", headers=alice).json()
    assert s["state"] == "paused" and s["elapsed_seconds"] == 600
    clock["now"] = t0 + timedelta(minutes=30)  # paused time doesn't count
    assert client.get("/api/focus", headers=alice).json()["elapsed_seconds"] == 600
    client.post("/api/focus/resume", headers=alice)
    clock["now"] = t0 + timedelta(minutes=46)  # 10 + 16 > 25 → completes
    s = client.get("/api/focus", headers=alice).json()
    assert s["state"] == "idle" and s["completed_today"] == 1 and s["focus_seconds_today"] == 1500


def test_focus_reset_and_errors(client, alice):
    assert client.post("/api/focus/pause", headers=alice).status_code == 409
    client.post("/api/focus/start", json={}, headers=alice)
    s = client.post("/api/focus/reset", headers=alice).json()
    assert s["state"] == "idle" and s["completed_today"] == 0


def test_settings_defaults_and_patch(client, alice):
    s = client.get("/api/settings", headers=alice).json()
    assert s["display"]["theme"] == "midnight" and s["health"]["water_target_ml"] is None
    display = s["display"] | {"theme": "paper", "profiles": {"ambient": {"slides": [
        {"id": "clock", "enabled": True, "duration": 20}, {"id": "weather", "enabled": False, "duration": 10}]}}}
    r = client.patch("/api/settings", json={"display": display}, headers=alice)
    assert r.status_code == 200 and r.json()["display"]["profiles"]["ambient"]["slides"][1]["enabled"] is False
    assert client.get("/api/settings", headers=alice).json()["display"]["theme"] == "paper"


def test_settings_validation(client, alice):
    bad = [{"display": {"theme": "neon"}}, {"preferences": {"workday_start": "25:00"}},
           {"display": {"profiles": {"x": {"slides": [{"id": "Bad Id!", "duration": 5}]}}}},
           {"display": {"custom_colors": {"bg": "red"}}}]
    for body in bad:
        assert client.patch("/api/settings", json=body, headers=alice).status_code == 422, body

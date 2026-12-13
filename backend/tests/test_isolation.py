"""One user must never reach another user's rows by changing IDs."""
import pytest


def _create_all(client, h):
    return {
        "tasks": client.post("/api/tasks", json={"title": "secret"}, headers=h).json()["id"],
        "notes": client.post("/api/notes", json={"text": "private"}, headers=h).json()["id"],
        "meals": client.post("/api/meals", json={"name": "lunch"}, headers=h).json()["id"],
        "career": client.post("/api/career", json={"company": "Acme", "role": "Eng"}, headers=h).json()["id"],
        "devices": client.post("/api/devices", json={"name": "laptop"}, headers=h).json()["device"]["id"],
        "reminders": client.post("/api/reminders", json={"title": "drink", "time_of_day": "10:00"},
                                 headers=h).json()["id"],
        "plans": client.post("/api/workouts/plans", json={"name": "Push"}, headers=h).json()["id"],
        "water": client.post("/api/hydration", json={"amount_ml": 250}, headers=h).json()["id"],
    }


@pytest.mark.parametrize("method,path,body", [
    ("PATCH", "/api/tasks/{tasks}", {"title": "pwned"}),
    ("DELETE", "/api/tasks/{tasks}", None),
    ("DELETE", "/api/notes/{notes}", None),
    ("POST", "/api/notes/{notes}/to-task", {}),
    ("PATCH", "/api/meals/{meals}", {"eaten": True}),
    ("DELETE", "/api/meals/{meals}", None),
    ("PATCH", "/api/career/{career}", {"status": "rejected"}),
    ("DELETE", "/api/career/{career}", None),
    ("PATCH", "/api/devices/{devices}", {"paused": True}),
    ("DELETE", "/api/devices/{devices}", None),
    ("DELETE", "/api/reminders/{reminders}", None),
    ("PUT", "/api/workouts/plans/{plans}", {"name": "x"}),
    ("DELETE", "/api/hydration/{water}", None),
])
def test_cross_user_access_is_404(client, alice, bob, method, path, body):
    ids = _create_all(client, alice)
    r = client.request(method, path.format(**ids), json=body, headers=bob)
    assert r.status_code == 404, r.text


def test_lists_only_show_own_rows(client, alice, bob):
    _create_all(client, alice)
    for path in ("/api/tasks", "/api/notes", "/api/career", "/api/devices", "/api/reminders",
                 "/api/workouts/plans"):
        assert client.get(path, headers=bob).json() == [], path
    assert client.get("/api/meals/today", headers=bob).json()["meals"] == []
    assert client.get("/api/hydration/today", headers=bob).json()["consumed_ml"] == 0


def test_focus_cannot_reference_other_users_task(client, alice, bob):
    tid = client.post("/api/tasks", json={"title": "secret"}, headers=alice).json()["id"]
    assert client.post("/api/focus/start", json={"task_id": tid}, headers=bob).status_code == 404


def test_settings_are_per_user(client, alice, bob):
    client.patch("/api/settings", json={"health": {"water_target_ml": 3000}}, headers=alice)
    assert client.get("/api/settings", headers=bob).json()["health"]["water_target_ml"] is None

import pytest
from starlette.websockets import WebSocketDisconnect


def _token(h):
    return h["Authorization"].split()[1]


def test_client_ws_requires_auth(client, alice):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "auth", "token": "garbage"})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4401
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "auth", "token": _token(alice)})
        assert ws.receive_json() == {"type": "ready"}
        ws.send_json({"type": "ping"})
        assert ws.receive_json() == {"type": "pong"}


def test_ws_receives_invalidation(client, alice):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"type": "auth", "token": _token(alice)})
        ws.receive_json()
        client.post("/api/tasks", json={"title": "x"}, headers=alice)
        assert ws.receive_json() == {"type": "invalidate", "resource": "tasks"}


def _pair(client, h, name="Laptop"):
    return client.post("/api/devices", json={"name": name}, headers=h).json()


METRICS = {"hostname": "box", "cpu": {"percent": 12.5, "temp_c": None}, "memory": {"percent": 40},
           "gpus": [], "disks": [{"mount": "C:\\", "percent": 50, "used": 1, "total": 2}],
           "active_app": {"app": "Code.exe", "title": "secret.txt - VS Code"}, "evil": "ignored"}


def test_agent_auth_and_telemetry_with_privacy(client, alice):
    paired = _pair(client, alice)
    with client.websocket_connect("/ws/agent") as ws:
        ws.send_json({"type": "hello", "token": "da_wrong"})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()
    with client.websocket_connect("/ws/agent") as ws:
        ws.send_json({"type": "hello", "token": paired["token"]})
        cfg = ws.receive_json()
        assert cfg["type"] == "config" and cfg["track_active_apps"] is False
        ws.send_json({"type": "telemetry", "metrics": METRICS})
        ws.receive_json()
        dev = client.get("/api/devices", headers=alice).json()[0]
        assert dev["online"] and dev["latest"]["cpu"]["percent"] == 12.5
        assert dev["latest"]["cpu"]["temp_c"] is None  # unavailable stays unavailable
        assert "active_app" not in dev["latest"] and "evil" not in dev["latest"]
        assert client.get("/api/devices/apps", headers=alice).json()["enabled"] is False

        client.patch("/api/settings", json={"privacy": {"track_active_apps": True}}, headers=alice)
        ws.send_json({"type": "telemetry", "metrics": METRICS})
        assert ws.receive_json()["track_active_apps"] is True
        apps = client.get("/api/devices/apps", headers=alice).json()
        assert apps["today"][0]["app"] == "Code.exe" and apps["current"][0]["title"] == ""  # titles off
    assert client.get("/api/devices", headers=alice).json()[0]["online"] is False


def test_unpaired_agent_is_dropped(client, alice):
    paired = _pair(client, alice)
    with client.websocket_connect("/ws/agent") as ws:
        ws.send_json({"type": "hello", "token": paired["token"]})
        ws.receive_json()
        client.delete(f"/api/devices/{paired['device']['id']}", headers=alice)
        ws.send_json({"type": "telemetry", "metrics": METRICS})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_agent_http_fallback(client, alice, bob):
    paired = _pair(client, alice)
    assert client.post("/api/agent/telemetry", json={"metrics": METRICS},
                       headers={"Authorization": "Bearer nope"}).status_code == 401
    assert client.post("/api/agent/telemetry", json={"metrics": METRICS},
                       headers={"Authorization": f"Bearer {paired['token']}"}).status_code == 200
    assert client.get("/api/devices", headers=bob).json() == []


def test_career_webhook(client, alice, bob):
    issued = client.post("/api/integrations/career/token", headers=alice).json()
    payload = {"applications": [{"external_id": "job-1", "company": "Acme", "role": "Backend",
                                 "status": "applied"}]}
    assert client.post("/api/career/webhook", json=payload).status_code == 401
    h = {"Authorization": f"Bearer {issued['token']}"}
    assert client.post("/api/career/webhook", json=payload, headers=h).json() == {"created": 1, "updated": 0}
    payload["applications"][0]["status"] = "interview"
    assert client.post("/api/career/webhook", json=payload, headers=h).json() == {"created": 0, "updated": 1}
    s = client.get("/api/career/summary", headers=alice).json()
    assert s["counts"] == {"interview": 1}
    assert client.get("/api/career", headers=bob).json() == []
    # rotating the token invalidates the old one
    client.post("/api/integrations/career/token", headers=alice)
    assert client.post("/api/career/webhook", json=payload, headers=h).status_code == 401


def test_health_endpoints(client, alice):
    client.patch("/api/settings", json={"health": {"water_target_ml": 2000, "protein_target_g": 120}}, headers=alice)
    client.post("/api/hydration", json={"amount_ml": 500}, headers=alice)
    h = client.get("/api/hydration/today", headers=alice).json()
    assert h["consumed_ml"] == 500 and h["remaining_ml"] == 1500 and len(h["history"]) == 7
    m = client.post("/api/meals", json={"name": "Eggs", "protein_g": 30}, headers=alice).json()
    client.patch(f"/api/meals/{m['id']}", json={"eaten": True}, headers=alice)
    assert client.get("/api/meals/today", headers=alice).json()["protein_g"] == 30
    p = client.post("/api/workouts/plans", json={"name": "Full body", "exercises": [
        {"name": "Squat", "sets": 3, "reps": "8"}]}, headers=alice).json()
    w = client.get("/api/workouts/today", headers=alice).json()
    assert w["plan"]["name"] == "Full body" and not w["completed"]
    client.post("/api/workouts/complete", json={"plan_id": p["id"]}, headers=alice)
    prog = client.get("/api/progress/today", headers=alice).json()
    assert prog["workout"]["done"] and prog["water"]["ml"] == 500 and prog["protein"]["g"] == 30


def test_healthcheck(client):
    assert client.get("/api/health").json() == {"status": "ok"}

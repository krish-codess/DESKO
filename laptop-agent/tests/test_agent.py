import asyncio
import json
import sys

import pytest
from websockets.exceptions import ConnectionClosed
from websockets.frames import Close

from collectors import Collector, system
from communication import client
from communication.client import AgentConfig, Unauthorized, run_forever, session, ws_url
from config import store


# --- collectors -----------------------------------------------------------------
def test_snapshot_shape_is_real_and_honest():
    snap = Collector().snapshot(track_apps=False, titles=False)
    assert 0 <= snap["cpu"]["percent"] <= 100
    assert snap["memory"]["total"] > 0
    assert snap["disks"] and all(0 <= d["percent"] <= 100 for d in snap["disks"])
    assert "active_app" not in snap  # not collected unless enabled
    assert snap["cpu"]["temp_c"] is None or 0 < snap["cpu"]["temp_c"] < 125
    assert isinstance(snap["gpus"], list)  # [] when no NVIDIA GPU, never fabricated
    json.dumps(snap)


def test_network_rate_needs_two_samples():
    n = system.NetworkRate()
    assert n.sample()["recv_bps"] is None
    assert n.sample()["recv_bps"] is not None


def test_battery_absent_is_none(monkeypatch):
    monkeypatch.setattr(system.psutil, "sensors_battery", lambda: None)
    assert system.battery() is None


@pytest.mark.skipif(sys.platform != "win32", reason="Windows foreground window API")
def test_active_app_respects_title_flag():
    from collectors import active_app
    a = active_app.foreground(include_title=False)
    assert a is None or a["title"] == ""


# --- config / security ----------------------------------------------------------
def test_config_whitelist_and_clamping():
    c = AgentConfig()
    c.apply({"type": "config", "paused": True, "interval": 0.01, "track_active_apps": False,
             "store_window_titles": True, "exec": "rm -rf /", "command": "shutdown"})
    assert c.paused and c.interval == 2 and not c.store_window_titles  # titles require tracking
    assert not hasattr(c, "exec") and not hasattr(c, "command")
    c.apply({"type": "run", "paused": False})  # wrong frame type ignored
    assert c.paused
    c.apply({"type": "config", "interval": "5; reboot"})  # wrong type ignored
    assert c.interval == 2


def test_token_store_roundtrip(tmp_path):
    p = store.save("https://x.test/", "da_secret", tmp_path / "agent.json")
    raw = p.read_text()
    if sys.platform == "win32":
        assert "da_secret" not in raw and "dpapi:" in raw
    assert store.load(p) == ("https://x.test", "da_secret")


def test_ws_url():
    assert ws_url("https://a.b") == "wss://a.b/ws/agent"
    assert ws_url("http://192.168.1.5:8000/") == "ws://192.168.1.5:8000/ws/agent"


# --- communication --------------------------------------------------------------
class FakeWS:
    def __init__(self, replies, fail_after=None, close_code=None):
        self.sent, self.replies, self.fail_after, self.close_code = [], list(replies), fail_after, close_code

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def send(self, m):
        self.sent.append(json.loads(m))
        if self.fail_after is not None and len(self.sent) > self.fail_after:
            raise ConnectionClosed(Close(self.close_code or 1006, ""), None)

    async def recv(self):
        if not self.replies:
            raise ConnectionClosed(Close(self.close_code or 1006, ""), None)
        return json.dumps(self.replies.pop(0))


def test_session_sends_hello_then_telemetry(monkeypatch):
    monkeypatch.setattr(client.asyncio, "sleep", _nosleep)
    ws = FakeWS([{"type": "config", "interval": 2}, {"type": "config"}, {"type": "config"}])
    with pytest.raises(ConnectionClosed):
        asyncio.run(session("http://h", "tok", AgentConfig(), lambda c: {"cpu": {"percent": 1}}, lambda *a, **k: ws))
    assert ws.sent[0] == {"type": "hello", "token": "tok"}
    assert ws.sent[1]["type"] == "telemetry" and ws.sent[1]["metrics"]["cpu"]["percent"] == 1


def test_paused_sends_no_metrics(monkeypatch):
    monkeypatch.setattr(client.asyncio, "sleep", _nosleep)
    ws = FakeWS([{"type": "config", "paused": True}, {"type": "config", "paused": True}])
    calls = []
    with pytest.raises(ConnectionClosed):
        asyncio.run(session("http://h", "t", AgentConfig(), lambda c: calls.append(1) or {}, lambda *a, **k: ws))
    assert calls == [] and ws.sent[1]["metrics"] == {}


def test_reconnects_after_network_errors(monkeypatch):
    monkeypatch.setattr(client.asyncio, "sleep", _nosleep)
    attempts = []

    def connect(*a, **k):
        attempts.append(1)
        raise OSError("network down")

    asyncio.run(run_forever("http://h", "t", lambda c: {}, connect, max_attempts=4))
    assert len(attempts) == 4


def test_revoked_token_stops_retrying(monkeypatch):
    monkeypatch.setattr(client.asyncio, "sleep", _nosleep)
    with pytest.raises(Unauthorized):
        asyncio.run(run_forever("http://h", "t", lambda c: {}, lambda *a, **k: FakeWS([], close_code=4401), max_attempts=5))


def test_backoff_is_bounded():
    assert all(0 < client.backoff(i) <= 75 for i in range(20))


async def _nosleep(*_):
    return None

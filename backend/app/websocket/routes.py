"""WebSocket endpoints.

/ws        display clients (phone, browser). First frame must be {"type":"auth","token":...}.
/ws/agent  laptop agents. First frame must be {"type":"hello","token":...}. Agents may only send
           telemetry; the server may only send them a fixed config document. There is no message
           type that causes the agent to execute anything.
"""
import asyncio
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.db import SessionLocal
from app.core.deps import session_for_token
from app.services import devices
from app.websocket.hub import hub

router = APIRouter()
log = logging.getLogger("deskos.ws")
AUTH_TIMEOUT = 10


async def _first_frame(ws: WebSocket, expected: str) -> str | None:
    try:
        msg = await asyncio.wait_for(ws.receive_json(), AUTH_TIMEOUT)
    except (asyncio.TimeoutError, ValueError, WebSocketDisconnect):
        return None
    if not isinstance(msg, dict) or msg.get("type") != expected or not isinstance(msg.get("token"), str):
        return None
    return msg["token"]


@router.websocket("/ws")
async def client_socket(ws: WebSocket):
    await ws.accept()
    token = await _first_frame(ws, "auth")
    with SessionLocal() as db:
        s = session_for_token(db, token) if token else None
        user_id = s.user_id if s else None
    if not user_id:
        await ws.close(code=4401, reason="unauthorized")
        return
    hub.add(user_id, ws)
    await ws.send_json({"type": "ready"})
    try:
        while True:
            msg = await ws.receive_json()
            if isinstance(msg, dict) and msg.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except (WebSocketDisconnect, ValueError):
        pass
    finally:
        hub.remove(user_id, ws)


@router.websocket("/ws/agent")
async def agent_socket(ws: WebSocket):
    await ws.accept()
    token = await _first_frame(ws, "hello")
    with SessionLocal() as db:
        device = devices.authenticate(db, token) if token else None
        ids = (device.id, device.user_id) if device else None
        config = devices.agent_config(db, device) if device else None
    if not ids:
        await ws.close(code=4401, reason="unauthorized")
        return
    device_id, user_id = ids
    await ws.send_json(config)
    devices.set_online(user_id, device_id, True)
    try:
        while True:
            msg = await ws.receive_json()
            if not isinstance(msg, dict) or msg.get("type") != "telemetry":
                continue
            with SessionLocal() as db:
                reply = devices.ingest(db, device_id, msg)
            if reply is None:  # device revoked while connected
                await ws.close(code=4401, reason="revoked")
                return
            await ws.send_json(reply)
    except (WebSocketDisconnect, ValueError):
        pass
    finally:
        devices.set_online(user_id, device_id, False)

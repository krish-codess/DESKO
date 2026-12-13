"""Per-user fan-out of live events to connected display clients.

Messages are small hints ({"type": "invalidate", "resource": "tasks"}) or live payloads
(telemetry, reminders). Clients refetch through the REST API, which stays the source of truth.
"""
import asyncio
import logging
from collections import defaultdict

from fastapi import WebSocket

log = logging.getLogger("deskos.ws")


class Hub:
    # ponytail: in-process only; with several backend workers, put Redis pub/sub behind publish().
    def __init__(self) -> None:
        self.clients: dict[int, set[WebSocket]] = defaultdict(set)
        self.loop: asyncio.AbstractEventLoop | None = None

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    def add(self, user_id: int, ws: WebSocket) -> None:
        self.clients[user_id].add(ws)

    def remove(self, user_id: int, ws: WebSocket) -> None:
        self.clients[user_id].discard(ws)

    async def send(self, user_id: int, message: dict) -> None:
        for ws in list(self.clients.get(user_id, ())):
            try:
                await ws.send_json(message)
            except Exception:  # client went away mid-send
                self.remove(user_id, ws)

    def publish(self, user_id: int, message: dict) -> None:
        """Safe to call from sync route handlers (threadpool) or the event loop."""
        if not self.loop or not self.clients.get(user_id):
            return
        try:
            running = asyncio.get_running_loop()
        except RuntimeError:
            running = None
        if running is self.loop:
            self.loop.create_task(self.send(user_id, message))
        else:
            asyncio.run_coroutine_threadsafe(self.send(user_id, message), self.loop)

    def invalidate(self, user_id: int, *resources: str) -> None:
        for r in resources:
            self.publish(user_id, {"type": "invalidate", "resource": r})


hub = Hub()

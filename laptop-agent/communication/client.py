"""Outbound-only connection to the DESKOS backend.

Security model: the agent initiates every connection (no listening ports). The only messages it
acts on are `config` frames, from which it reads four whitelisted fields. There is no code path
that executes commands, opens files or runs programs on behalf of the server.
"""
import asyncio
import json
import logging
import random
from dataclasses import dataclass
from typing import Callable

import websockets
from websockets.exceptions import ConnectionClosed, InvalidStatus

log = logging.getLogger("deskos.agent")


@dataclass
class AgentConfig:
    paused: bool = False
    interval: float = 5.0
    track_active_apps: bool = False
    store_window_titles: bool = False

    def apply(self, msg: dict) -> None:
        """Accept only known keys with sane types and ranges; ignore everything else."""
        if not isinstance(msg, dict) or msg.get("type") != "config":
            return
        if isinstance(msg.get("paused"), bool):
            self.paused = msg["paused"]
        if isinstance(msg.get("interval"), (int, float)):
            self.interval = float(min(60, max(2, msg["interval"])))
        if isinstance(msg.get("track_active_apps"), bool):
            self.track_active_apps = msg["track_active_apps"]
        if isinstance(msg.get("store_window_titles"), bool):
            self.store_window_titles = msg["store_window_titles"] and self.track_active_apps


class Unauthorized(Exception):
    """Token rejected: the device was removed in DESKOS. Retrying won't help."""


def ws_url(server: str) -> str:
    return server.replace("https://", "wss://", 1).replace("http://", "ws://", 1).rstrip("/") + "/ws/agent"


def backoff(attempt: int) -> float:
    return min(60.0, 2 ** min(attempt, 6)) * (0.75 + random.random() * 0.5)


async def session(server: str, token: str, cfg: AgentConfig, snapshot: Callable[[AgentConfig], dict],
                  connect=websockets.connect) -> None:
    """One connected session; returns/raises when the connection ends."""
    async with connect(ws_url(server), open_timeout=15, ping_interval=20, ping_timeout=20, max_size=2**16) as ws:
        await ws.send(json.dumps({"type": "hello", "token": token}))
        cfg.apply(json.loads(await asyncio.wait_for(ws.recv(), 15)))
        log.info("connected to %s", server)
        while True:
            if not cfg.paused:
                metrics = await asyncio.to_thread(snapshot, cfg)
                await ws.send(json.dumps({"type": "telemetry", "metrics": metrics}))
                cfg.apply(json.loads(await asyncio.wait_for(ws.recv(), 15)))
                await asyncio.sleep(cfg.interval)
            else:
                # Paused: keep a heartbeat so un-pausing in the UI takes effect, but send no metrics.
                await ws.send(json.dumps({"type": "telemetry", "metrics": {}}))
                cfg.apply(json.loads(await asyncio.wait_for(ws.recv(), 15)))
                await asyncio.sleep(30)


async def run_forever(server: str, token: str, snapshot: Callable[[AgentConfig], dict],
                      connect=websockets.connect, max_attempts: int | None = None) -> None:
    cfg = AgentConfig()
    attempt = 0
    while max_attempts is None or attempt < max_attempts:
        try:
            await session(server, token, cfg, snapshot, connect)
            attempt = 0
        except ConnectionClosed as e:
            code = e.rcvd.code if e.rcvd else None
            if code == 4401:
                raise Unauthorized("Device token rejected — pair this laptop again from DESKOS Settings.")
            log.warning("connection closed (%s)", code)
        except InvalidStatus as e:
            log.warning("server refused connection: HTTP %s", e.response.status_code)
        except (OSError, asyncio.TimeoutError) as e:
            log.warning("cannot reach %s: %s", server, e)
        attempt += 1
        delay = backoff(attempt)
        log.info("reconnecting in %.0fs", delay)
        await asyncio.sleep(delay)

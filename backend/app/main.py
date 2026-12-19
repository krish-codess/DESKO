import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api import (agenda, alfred, auth, career, devices, focus, health, integrations, notes, planning,
                     progress, reminders, settings, tasks, weather)
from app.core.config import get_settings
from app.core.db import engine
from app.scheduler import loop
from app.websocket import routes as ws_routes
from app.websocket.hub import hub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    hub.bind(asyncio.get_running_loop())
    task = asyncio.create_task(loop.run()) if get_settings().scheduler_enabled else None
    yield
    if task:
        task.cancel()


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="DESKOS", lifespan=lifespan, docs_url=None if s.is_production else "/api/docs",
                  openapi_url=None if s.is_production else "/api/openapi.json")
    if s.cors_origins:
        app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_methods=["*"],
                           allow_headers=["Authorization", "Content-Type"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Permissions-Policy", "camera=(), geolocation=(self), microphone=(self)")
        return resp

    for r in (auth, settings, tasks, focus, weather, agenda, integrations, health, reminders, career, notes,
              planning, progress, alfred):
        app.include_router(r.router)
    app.include_router(devices.router)
    app.include_router(devices.agent_router)
    app.include_router(ws_routes.router)

    @app.get("/api/health", tags=["meta"])
    def healthcheck():
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        return {"status": "ok"}

    @app.get("/api/server-info", tags=["meta"])
    def server_info():
        from app.integrations import google_calendar
        from app.notifications import push
        return {"registration": s.allow_registration, "google_calendar": google_calendar.configured(),
                "ai": bool(s.anthropic_api_key), "push": push.enabled()}

    dist = Path(s.frontend_dist) if s.frontend_dist else None
    if dist and (dist / "index.html").exists():
        app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str):
            if path.startswith(("api/", "ws")):
                return JSONResponse({"detail": "Not found"}, status_code=404)
            f = (dist / path).resolve()
            if path and f.is_file() and dist.resolve() in f.parents:
                resp = FileResponse(f)
                if path == "sw.js":  # service worker must revalidate so updates roll out
                    resp.headers["Cache-Control"] = "no-cache"
                return resp
            return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})

    return app


app = create_app()

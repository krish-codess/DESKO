# DESKOS

A quiet personal desk operating system. An old phone on your desk shows a rotating, glanceable
dashboard — schedule, tasks, focus timer, laptop health, water, meals, workouts, reminders and
job-search progress. The same app installs on any phone, tablet or browser.

The phone is **only a display**. A backend (on your laptop, or a server) holds all data, runs the
reminder scheduler and integrations, and receives telemetry from a small Windows agent.

```
 ┌──────────────┐  HTTPS/WSS   ┌────────────────────────────┐  outbound WSS  ┌───────────────┐
 │ Phone / PWA  │◀────────────▶│ DESKOS backend (FastAPI)   │◀───────────────│ Laptop agent  │
 │ (any device) │              │ API · scheduler · live hub │                │ (read-only)   │
 └──────────────┘              │ SQLite / PostgreSQL        │                └───────────────┘
                               └──────┬──────────────┬──────┘
                                      │              │
                          Google Calendar     Your career system (webhook)
```

## Quick start (personal, on your laptop)

```powershell
# backend
cd backend
py -3.11 -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
# frontend
cd ..\frontend; npm ci; npm run build
# run (serves the app + API on port 8000)
cd ..\backend
$env:DESKOS_FRONTEND_DIST="..\frontend\dist"; $env:DESKOS_DATABASE_URL="sqlite:///./data/deskos.db"
mkdir data -Force; .\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000`, create an account, complete onboarding. Then follow
[docs/phone-setup.md](docs/phone-setup.md) for the desk phone and
[docs/laptop-agent.md](docs/laptop-agent.md) for laptop metrics.

## Documentation

| Doc | What's in it |
|---|---|
| [architecture.md](docs/architecture.md) | Components, module boundaries, slide registry, data flow |
| [setup.md](docs/setup.md) | Development setup, configuration, integrations, tests |
| [deployment.md](docs/deployment.md) | Local (Mode A) and hosted (Mode B) deployment, backups |
| [phone-setup.md](docs/phone-setup.md) | Old Android phone as a desk display, step by step |
| [laptop-agent.md](docs/laptop-agent.md) | Windows agent install, privacy, troubleshooting |
| [api.md](docs/api.md) | REST/WebSocket API, career webhook contract |
| [security.md](docs/security.md) | Threat model and controls |

## Repository layout

```
backend/        FastAPI modular monolith, Alembic migrations, tests
frontend/       React + TypeScript PWA; each slide is a module in src/features/<slide>/
laptop-agent/   Windows telemetry agent (Python), installer scripts, tests
deployment/     Dockerfile, local and hosted compose files, Caddy, backups
docs/           Guides
```

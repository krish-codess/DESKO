# Architecture

## Principles

1. **The phone is a thin client.** It renders, caches the last-known data for offline display, and
   sends user actions. It never stores the source of truth, schedules jobs, or talks to integrations.
   Replacing the phone = signing in on another phone.
2. **One codebase, two deployments.** The same backend runs on your laptop with SQLite (Mode A) or
   on a server with PostgreSQL behind HTTPS (Mode B). The client just needs a URL.
3. **Multi-user from day one.** Every user-owned row has `user_id`; isolation is enforced in one place.
4. **Modular monolith.** Clear module boundaries, one process. Extract later only if needed.

## Backend (`backend/app`)

| Path | Responsibility |
|---|---|
| `main.py` | App factory, routers, security headers, SPA serving, scheduler start |
| `core/` | Config (env only), DB engine & `UTCDateTime`, password hashing & tokens & encryption, auth dependencies, audit log, rate limiter, time-zone helpers |
| `models/` | SQLAlchemy models grouped by domain: `user`, `productivity`, `health`, `system` |
| `schemas/` | Pydantic request/response models and the settings documents |
| `repositories/scoped.py` | **The isolation boundary**: `scoped(Model, user)` for queries, `owned(db, Model, id, user)` for single rows (another user's row → 404) |
| `api/` | One router per domain: auth, settings, tasks, focus, weather, agenda, integrations, health, reminders, career, notes, planning, progress, devices |
| `services/` | Domain logic: focus state machine, calendar aggregation, scheduling maths, reminders, devices/telemetry, mail |
| `integrations/` | `calendar_base.CalendarProvider` protocol with `LocalCalendar` and `GoogleCalendar`; `weather` provider (Open-Meteo); shared HTTP client (mockable) |
| `ai/parser.py` | Free-text → structured plan. Claude (structured output) when `ANTHROPIC_API_KEY` is set; deterministic rule parser otherwise or on failure |
| `scheduler/loop.py` | Asyncio loop: fires due reminders every 20 s; creates derived reminders (deadlines, meetings, follow-ups) every 5 min |
| `notifications/push.py` | Web Push (VAPID), best-effort |
| `websocket/` | `hub` (per-user fan-out) and `/ws` (clients) + `/ws/agent` (laptop agents) |

### Data flow for a change

`PATCH /api/tasks/7` → `owned()` checks the row belongs to the caller → commit →
`hub.invalidate(user, "tasks")` → every open screen of *that user* receives
`{"type":"invalidate","resource":"tasks"}` → their Tasks slide refetches. REST stays the source of truth;
the socket only carries hints, telemetry and reminders.

### Calendars

`services/calendar.py` aggregates providers: the built-in local calendar always, Google when connected.
Reads merge all providers; writes go to Google if connected, else local. Adding Outlook means
implementing the four `CalendarProvider` methods and registering it in `providers()` — the planner
and agenda don't change. Calendar writes only happen from explicit user actions
(`POST/PUT/DELETE /api/agenda/events`, the latter requiring `confirm=true`) or `POST /api/planning/approve`.

### Reminders

Definitions (`reminders`) are recurring (`time_of_day` + weekdays, or `every_minutes` inside a window)
or one-shot (`fire_at`). `next_fire_at` is precomputed in the user's time zone and pushed past quiet
hours. Firing writes a `reminder_events` row (history), sends a WebSocket message and a Web Push.
Snooze sets `snoozed_until`; dismiss marks the event.

## Frontend (`frontend/src`)

```
app/            App, router, providers (Auth, Settings/theme)
components/
  carousel/     registry.ts · resolveSlides.ts · useCarouselEngine.ts · Carousel.tsx · SlideBoundary.tsx
  layout/       AppShell, ReminderToaster
  navigation/   QuickCapture, ConnectionStatus
  shared/       SlideFrame, StateView, Meter (Bar/Ring), Sheet, Form, LocationSearch
features/<x>/   slide.ts (definition) · XSlide.tsx · api.ts (fetchers + hooks) · types.ts · XSlide.test.tsx
hooks/          useResource (fetch + offline cache + live invalidation), useNow, useWakeLock
services/       api/client.ts (fetch wrapper), websocket/live.ts (reconnecting socket)
pages/          Login, Register, ResetPassword, Onboarding, Dashboard, Desk, Plan, Review, settings/*
```

### Slide registry

Each feature exports a `SlideDefinition` from `features/<name>/slide.ts`:

```ts
export default defineSlide({
  id: 'hydration',
  title: 'Hydration',
  description: 'Water against your daily target, with quick-add',
  load: () => import('./HydrationSlide'),   // own lazy chunk
  defaultDuration: 10,
  profiles: ['health', 'ambient'],
  priority: 62,
  requiredIntegrations: [],
  timeOfDay: undefined,                     // or { start: '06:00', end: '11:00' }
  freshnessSeconds: undefined,
})
```

`registry.ts` discovers them with `import.meta.glob('/src/features/*/slide.ts')`.
**Adding a slide = adding a folder.** Nothing in the dashboard, carousel or settings changes; the
new slide appears in profiles that list it and in the Display settings for reordering.

### Carousel engine

- `resolveSlides(registry, display, now)` — pure: picks the profile (time-of-day rules, else the
  chosen one), merges the user's stored order/durations/visibility with registry defaults (new
  slides appended, removed ones ignored), applies slide time windows, never returns an empty list.
- `useCarouselEngine` — pure timing/navigation: per-slide dwell, wrap-around, pause, an
  interaction hold that resumes after `resume_after_seconds`, stops while the tab is hidden, keeps
  the same slide when the list changes, remembers the active slide per session.
- `Carousel` — renders resolved slides lazily, keeps visited slides mounted (state survives
  switching), wraps each in `SlideBoundary` (error + Suspense) so one broken slide can't take down
  the board, and handles swipe/keyboard.

### Data and offline

`useResource(key, fetcher, {topics, refreshMs})` keeps each feature's data local to that feature,
caches the last good response in `localStorage` (shown with an "offline copy" marker when the
server is unreachable), refetches on live invalidation, focus and interval. The service worker
caches the app shell and hashed assets; API responses are never cached by the service worker.

## Laptop agent (`laptop-agent/`)

`collectors/` (psutil, NVML, WMI thermal zone, foreground window) → `communication/client.py`
(outbound WebSocket, backoff, whitelisted config) → `agent/__main__.py` (CLI). See
[laptop-agent.md](laptop-agent.md) and [security.md](security.md).

## Scaling notes (known ceilings)

- WebSocket hub, rate limiter and scheduler are in-process → run **one** API worker. To scale out,
  add Redis pub/sub behind `hub.publish` and run the scheduler in a single dedicated process.
- Schedule proposals are greedy first-fit, not an optimiser.

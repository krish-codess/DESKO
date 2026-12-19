# API

All endpoints are under `/api`. Authenticated endpoints need `Authorization: Bearer <session token>`
(from `/api/auth/login` or `/register`). Interactive docs at `/api/docs` in development.
Rows belonging to another user always return **404**.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | `{email, password(≥10), display_name, timezone}` → `{token, user}`. Rate-limited. |
| POST | `/auth/login` | `{email, password}` → `{token, user}`. Rate-limited, audited. |
| POST | `/auth/logout` | Revokes the current session |
| GET/PATCH | `/auth/me` | `display_name`, `timezone`, `onboarded` |
| GET | `/auth/sessions` · DELETE `/auth/sessions/{id}` | List / revoke sessions |
| POST | `/auth/change-password` | Revokes other sessions |
| POST | `/auth/password-reset/request` · `/confirm` | Same response whether or not the email exists; 1-hour single-use token; confirm revokes all sessions |
| POST | `/auth/delete-account` | `{password}`; deletes all the user's data |

## Settings
`GET /settings`, `PATCH /settings` with any of `display`, `preferences`, `health`, `privacy`
(see `backend/app/schemas/settings.py`).

## Productivity
- Tasks: `GET /tasks/today`, `GET /tasks?include_completed=`, `POST /tasks`, `PATCH /tasks/{id}` (`completed: bool`), `DELETE /tasks/{id}`
- Focus: `GET /focus`, `POST /focus/start {kind, minutes?, task_id?}`, `/pause`, `/resume`, `/reset`
- Notes: `GET /notes`, `POST /notes`, `DELETE /notes/{id}`, `POST /notes/{id}/to-task`
- Agenda: `GET /agenda/today`, `GET /agenda/range?start&end`, `POST /agenda/events`, `PUT /agenda/events/{id}`, `DELETE /agenda/events/{id}?confirm=true`
- Planning: `POST /planning/parse {text}`, `POST /planning/propose {items}`, `POST /planning/approve {items}` (only this writes)
- Alfred: `GET /alfred/playbook`, `PUT /alfred/playbook?filename=x.xlsx` (raw .xlsx body, max 5 MB), `DELETE /alfred/playbook`, `POST /alfred/today` → items in the `/planning/parse` shape plus `note`; feed them to `/planning/propose`
- Progress: `GET /progress/today`, `GET /progress/tomorrow`
- Weather: `GET /weather`, `GET /weather/geocode?q=`

## Health
- `GET /hydration/today`, `POST /hydration {amount_ml}`, `DELETE /hydration/{id}`
- `GET /meals/today`, `POST /meals`, `PATCH /meals/{id}` (`eaten`), `DELETE /meals/{id}`, `POST /meals/repeat-yesterday`
- `GET/POST /workouts/plans`, `PUT/DELETE /workouts/plans/{id}`, `GET /workouts/today`, `POST /workouts/complete`, `DELETE /workouts/logs/{id}`

## Reminders & push
- `GET/POST /reminders`, `PUT/DELETE /reminders/{id}` — exactly one of `time_of_day`, `every_minutes` (+window), `fire_at`
- `GET /reminders/upcoming`, `GET /reminders/history?days=`
- `POST /reminders/events/{id}/dismiss`, `POST /reminders/events/{id}/snooze {minutes}`
- `GET /push/key`, `POST /push/subscribe`, `POST /push/unsubscribe`

## Devices (laptop agents)
- `GET /devices`, `POST /devices {name}` → `{device, token}` (token shown once), `PATCH /devices/{id} {name?, paused?}`, `DELETE /devices/{id}`
- `GET /devices/apps`, `DELETE /devices/apps/history`
- `POST /agent/telemetry` — HTTP fallback for agents (`Authorization: Bearer <device token>`)

## Integrations
- `GET /integrations`
- Google: `GET /integrations/google/connect` → `{url}`, `GET /integrations/google/callback` (browser redirect), `GET/PUT /integrations/google/calendars`, `DELETE /integrations/google`
- Career: `POST /integrations/career/token` → `{token, webhook_url}` (rotates), `DELETE /integrations/career`

## Career
`GET /career`, `GET /career/summary`, `POST /career`, `PATCH /career/{id}`, `DELETE /career/{id}`.

### Career webhook

Your external job-discovery/application system pushes state to DESKOS. DESKOS only stores and
displays it; it never applies, emails or messages anyone.

```
POST /api/career/webhook
Authorization: Bearer dc_...        (Settings → Integrations → Create webhook token)
Content-Type: application/json

{
  "applications": [
    {
      "external_id": "acme-backend-2026-03",      // required, your system's stable ID
      "company": "Acme",
      "role": "Backend Engineer",
      "applied_on": "2026-03-01",
      "status": "interview",                       // saved|applied|screening|interview|offer|shortlisted|rejected|withdrawn|ghosted
      "recruiter_name": "Sam Lee",
      "recruiter_contact": "sam@acme.example",
      "interview_at": "2026-03-10T15:00:00+05:30",
      "last_interaction_at": "2026-03-05T10:12:00Z",
      "next_follow_up": "2026-03-12",
      "notes": "Panel of 3"
    }
  ]
}
→ 200 {"created": 0, "updated": 1}
```

Upserts by `(user, external_id)`. Fields omitted in an update are left unchanged. Max 500 per call,
120 calls/min. `401` if the token is wrong or revoked. Follow-up dates and interviews automatically
become reminders.

Example (Python, from your job system):
```python
httpx.post(f"{DESKOS}/api/career/webhook", headers={"Authorization": f"Bearer {TOKEN}"},
           json={"applications": [app_dict]}, timeout=10).raise_for_status()
```

## WebSockets

**`/ws`** (display clients). Send `{"type":"auth","token":"<session token>"}` within 10 s. Server
replies `{"type":"ready"}` then pushes:
- `{"type":"invalidate","resource":"tasks"|"agenda"|"settings"|…}`
- `{"type":"telemetry","device_id":1,"metrics":{…}}`
- `{"type":"reminder","id":5,"kind":"water","title":"…","body":"","sound":false}`

Client may send `{"type":"ping"}`. Close code `4401` = bad token.

**`/ws/agent`** (laptop agents). Send `{"type":"hello","token":"<device token>"}`; receive a
`config` frame; then send `{"type":"telemetry","metrics":{…}}` and receive `config` after each.

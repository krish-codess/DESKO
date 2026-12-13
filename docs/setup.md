# Development setup

Requirements: Python 3.11+, Node 20+ (developed on Node 24), Git. Docker optional.

## Backend

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt -r requirements-dev.txt
mkdir data -Force
$env:DESKOS_DATABASE_URL = "sqlite:///./data/deskos.db"
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API docs (development only): http://localhost:8000/api/docs

## Frontend

```powershell
cd frontend
npm ci
npm run dev        # http://localhost:5173, proxies /api and /ws to :8000
```

To serve the built app from the backend instead (how phones use it): `npm run build`, then start the
backend with `DESKOS_FRONTEND_DIST=..\frontend\dist`.

## Tests

```powershell
cd backend;       .\.venv\Scripts\python -m pytest -q
cd frontend;      npm test; npm run typecheck
cd laptop-agent;  .\.venv\Scripts\python -m pytest -q
```

Backend tests build the schema through the real Alembic migrations.

## Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `DESKOS_ENV` | `development` | `production` disables API docs and requires a real secret |
| `DESKOS_SECRET_KEY` | dev value | **Required in production.** Keys token hashing, OAuth state signing and at-rest encryption of integration tokens. Changing it signs everyone out and makes stored Google tokens unreadable (users reconnect). |
| `DESKOS_DATABASE_URL` | `sqlite:///./deskos.db` | `postgresql+psycopg://user:pass@host/db` for hosted |
| `DESKOS_PUBLIC_URL` | `http://localhost:8000` | Externally reachable URL; used for OAuth redirect and reset links |
| `DESKOS_FRONTEND_DIST` | — | Path to built frontend to serve |
| `DESKOS_CORS_ORIGINS` | — | Comma-separated origins, only needed if the UI is served from a different origin |
| `DESKOS_ALLOW_REGISTRATION` | `true` | Set `false` once your household has accounts |
| `DESKOS_SESSION_DAYS` | `30` | Session lifetime |
| `DESKOS_SCHEDULER` | `true` | Run the reminder scheduler in this process |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | — | Enables Google Calendar |
| `ANTHROPIC_API_KEY` | — | Enables AI parsing of spoken/typed plans (rule-based parsing otherwise) |
| `DESKOS_AI_MODEL` | `claude-opus-5-5` | Claude model for plan parsing |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | — | Enables Web Push |
| `DESKOS_SMTP_URL` | — | `smtps://user:pass@host:465` for password-reset email. Without it, reset links are written to the server log. |

## Integrations

### Google Calendar

1. Google Cloud Console → create a project → **APIs & Services → Library** → enable *Google Calendar API*.
2. **OAuth consent screen**: External; add scopes `calendar.events` and `calendar.readonly`. While in
   *Testing* status, add each user's Google account (you, your brother) as a test user.
3. **Credentials → Create OAuth client ID → Web application.** Authorised redirect URI:
   `<DESKOS_PUBLIC_URL>/api/integrations/google/callback`
   (Google requires HTTPS for non-localhost redirect URIs; for LAN-only use, connect once from the
   laptop itself at `http://localhost:8000`, or use the hosted/Tailscale HTTPS URL.)
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, restart, then each user connects in
   **Settings → Integrations**.

Tokens are stored encrypted per user. Revoking access at myaccount.google.com is detected on next
use and shown as "Reconnect".

### AI plan parsing (Claude)

Set `ANTHROPIC_API_KEY` (server side only — never in the frontend). Parsing uses structured output
and falls back to the rule parser on any error. Without a key, the rule parser handles sentences
like "finish the report, gym for an hour, meeting at 4".

### Web Push

Generate VAPID keys once:
```powershell
.\.venv\Scripts\python -c "from py_vapid import Vapid; v=Vapid(); v.generate_keys(); import base64; from cryptography.hazmat.primitives import serialization as s; print('VAPID_PRIVATE_KEY=' + base64.urlsafe_b64encode(v.private_key.private_numbers().private_value.to_bytes(32,'big')).decode().rstrip('=')); print('VAPID_PUBLIC_KEY=' + base64.urlsafe_b64encode(v.public_key.public_bytes(s.Encoding.X962, s.PublicFormat.UncompressedPoint)).decode().rstrip('='))"
```
Push requires HTTPS. Each device opts in under **Settings → Reminders**.

### Career tracker

See [api.md](api.md#career-webhook). Each user creates their own webhook token in
**Settings → Integrations**.

### Voice input

The microphone button uses the browser's Web Speech API where available (Chrome on Android and
desktop). Elsewhere, use keyboard/OS dictation into the text field — Gboard's mic, Windows `Win+H`,
or Wispr Flow all work because they type into the field. DESKOS does not integrate with Wispr Flow
directly (no public API is assumed).

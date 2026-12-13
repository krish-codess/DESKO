# Security and privacy

## Accounts and sessions
- Passwords: scrypt (N=2¹⁴, r=8, p=1, 16-byte salt), constant-time comparison; failed logins for
  unknown emails still run a hash, to keep timing uniform.
- Sessions: 256-bit random opaque tokens; only an HMAC-SHA256 of the token is stored, so a DB leak
  doesn't yield usable tokens. Expire after `DESKOS_SESSION_DAYS`; revocable per device; password
  change revokes other sessions; password reset revokes all.
- Password reset tokens: single-use, 1 hour, stored hashed; the request endpoint returns the same
  response for unknown emails.
- Rate limits: login 10/5 min, registration 5/hour, reset 5/hour, plan parsing 30/10 min, career
  webhook 120/min (per IP, per process).
- Registration can be closed with `DESKOS_ALLOW_REGISTRATION=false`.

## Authorisation and isolation
- Every user-owned table has `user_id` with `ON DELETE CASCADE`.
- All row access goes through `repositories/scoped.py`: list queries are filtered by the caller's
  ID and single-row access returns 404 for rows owned by someone else (so IDs can't be probed).
- Cross-references are checked too (for example, starting a focus session on another user's task is 404).
- `tests/test_isolation.py` exercises every mutating endpoint with a second user.

## Integrations and secrets
- All secrets come from environment variables. The frontend contains no API keys; AI and calendar
  calls happen only on the backend.
- Google OAuth: `state` is HMAC-signed with the user ID and a timestamp (10-minute validity);
  access/refresh tokens are encrypted at rest with Fernet (key derived from `DESKOS_SECRET_KEY`).
  Disconnect revokes the token at Google and deletes it. Revocation by the user at Google is detected.
- Career webhook tokens: random, stored only as a hash, rotatable/revocable.
- Calendar writes happen only on explicit user actions; deletion requires `confirm=true`. All writes are audited.

## Laptop agent
- Outbound-only connection; no listening sockets on the laptop.
- Device tokens hashed server-side; stored on the laptop with Windows DPAPI.
- The protocol has no command channel. The agent applies four whitelisted, type- and
  range-checked config fields and ignores everything else (`tests/test_agent.py::test_config_whitelist_and_clamping`).
- Telemetry is schema-validated server-side; unknown fields are dropped.
- Foreground app tracking is off by default, window titles are a separate opt-in, both can be
  disabled at any time and the history deleted.

## Transport and browser
- HTTPS via Caddy in hosted mode, with HSTS. The agent warns when pairing over plain HTTP to a
  non-local address.
- Response headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: same-origin`, restrictive `Permissions-Policy`.
- CORS is off unless `DESKOS_CORS_ORIGINS` is set.
- WebSocket authentication is by first message, not URL query string, so tokens don't appear in access logs.
- API docs are disabled in production.

## Data minimisation and deletion
- No health targets, dietary assumptions or personal data are pre-filled.
- Account deletion removes all of the user's rows. Devices, integrations and app history can be
  deleted individually.

## Audit log
`audit_log` records: register, login, login_failed, password_changed, password_reset(_requested),
session_revoked, device_paired/removed, integration_connected/revoked, career_token_issued,
calendar_event_created/updated/deleted, plan_approved, account_deleted. No secrets are logged.

## Known limitations
- Rate limiter, WebSocket hub and scheduler are per-process: run a single API worker (as shipped).
- Session tokens live in `localStorage` (needed for a cross-origin "different server" client). An
  XSS bug would expose them; React escaping and the absence of third-party scripts (other than
  Google Fonts CSS) keep that surface small. A strict CSP is a recommended next step.
- In Mode A over plain HTTP on the LAN, traffic is unencrypted on your Wi-Fi. Use Tailscale or a
  local CA for HTTPS.

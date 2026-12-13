# Deployment

## Mode A — personal, on your laptop (or any always-on PC)

### Option 1: directly (no Docker)

Follow the Quick start in the [README](../README.md). To start it automatically at logon, create a
scheduled task running:

```
C:\path\to\DESKO\backend\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```
with *Start in* = `C:\path\to\DESKO\backend` and environment variables set via a small `start.ps1`.

Set a real `DESKOS_SECRET_KEY` even at home.

### Option 2: Docker

```powershell
copy deployment\local\.env.example deployment\local\.env   # fill in DESKOS_SECRET_KEY etc.
docker compose -f deployment/local/docker-compose.yml up -d --build
```

Data lives in the `deskos-data` volume (SQLite at `/data/deskos.db`).

### Reaching it from the phone

1. Find the laptop's LAN IP: `ipconfig` → *IPv4 Address* (e.g. `192.168.1.50`).
2. Allow inbound TCP 8000 on **Private** networks in Windows Firewall:
   `New-NetFirewallRule -DisplayName "DESKOS" -Direction Inbound -Protocol TCP -LocalPort 8000 -Profile Private -Action Allow`
3. On the phone (same Wi-Fi): `http://192.168.1.50:8000`.
4. Give the laptop a fixed IP (DHCP reservation in your router) so the URL doesn't change.

**HTTPS matters for a PWA.** Browsers only enable the service worker (offline mode, install),
screen wake lock and push notifications on `https://` or `localhost`. Plain `http://192.168.x.x`
works as a website but those features are off. Options, easiest first:

- **Tailscale** (free for personal use): install on laptop and phone, run
  `tailscale serve --bg 8000` on the laptop → a valid `https://<laptop>.<tailnet>.ts.net` URL that
  works on the phone anywhere. Recommended.
- **Caddy with an internal CA** on the laptop, then install Caddy's root certificate on the phone.
- For a dedicated desk phone only: Chrome flag `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
  with your `http://192.168.1.50:8000` origin. Works, but it's a developer flag.

## Mode B — hosted, multi-user

Server: any Linux VPS with Docker (1 vCPU / 1 GB RAM is enough for a family), a domain name.

```bash
git clone <your repo> deskos && cd deskos
cp deployment/hosted/.env.example deployment/hosted/.env
# set DESKOS_DOMAIN, POSTGRES_PASSWORD, DESKOS_SECRET_KEY (+ optional integrations)
# point an A record for DESKOS_DOMAIN at the server; open ports 80 and 443
docker compose -f deployment/hosted/docker-compose.yml up -d --build
```

Caddy obtains a Let's Encrypt certificate automatically and adds HSTS. The app container runs
migrations on start, runs as a non-root user and has a health check (`/api/health`).

Each person registers at `https://DESKOS_DOMAIN/register`. After everyone has signed up, set
`DESKOS_ALLOW_REGISTRATION=false` and `docker compose ... up -d` again.

Laptop agents connect outbound to `https://DESKOS_DOMAIN` — no port forwarding at anyone's home.

### Giving DESKOS to your brother

- **Same server (simplest):** he opens your DESKOS URL, registers his own account and goes through
  onboarding. His tasks, health data, calendar, devices and career data are invisible to you and
  vice versa. He pairs his own laptop from his own Settings → Devices.
- **His own installation:** he clones the repo and follows Mode A on his machine. Nothing in the
  code is specific to you.

## Backups and restore

**SQLite (Mode A):** stop the server (or use SQLite's online backup) and copy the DB file.
```powershell
.\backend\.venv\Scripts\python -c "import sqlite3; s=sqlite3.connect('backend/data/deskos.db'); d=sqlite3.connect('deskos-backup.db'); s.backup(d)"
```
Docker: `docker compose -f deployment/local/docker-compose.yml exec deskos python -c "import sqlite3; sqlite3.connect('/data/deskos.db').backup(sqlite3.connect('/data/backup.db'))"`, then `docker cp`.
Restore: stop the server, replace the file, start.

**PostgreSQL (Mode B):** `deployment/hosted/backup.sh /path/to/backups` (keeps 14). Cron it:
`0 3 * * * /opt/deskos/deployment/hosted/backup.sh /opt/deskos-backups`.
Restore:
```bash
docker compose -f deployment/hosted/docker-compose.yml exec -T db pg_restore -U deskos -d deskos --clean < deskos-YYYYmmdd.dump
```
Also back up `.env` — without `DESKOS_SECRET_KEY`, stored integration tokens can't be decrypted.

## Upgrades

`git pull` then rebuild (`docker compose ... up -d --build`) or reinstall requirements and run
`alembic upgrade head`. Migrations run automatically in the container.

## Logging

Logs go to stdout (`docker compose logs -f deskos`). Security-relevant actions are also stored in the
`audit_log` table (logins, failed logins, password changes, device pairing/removal, integration
connect/revoke, calendar writes, plan approvals, account deletion).

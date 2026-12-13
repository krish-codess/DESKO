# Windows laptop agent

A small Python program that reports system health to *your* DESKOS account. Windows 10/11.

## What it collects

| Metric | Source | When unavailable |
|---|---|---|
| CPU %, cores, frequency | psutil | — |
| CPU temperature | ACPI thermal zone via WMI | Often unavailable on Windows without admin/vendor drivers → shown as **n/a** |
| Memory | psutil | — |
| NVIDIA GPU %, memory, temperature | NVML (`nvidia-ml-py`) | No NVIDIA driver → "not reported by this hardware" |
| Disks | psutil | Drives without media are skipped |
| Network up/down rate | psutil counters | First sample has no rate |
| Battery %, charging | psutil | Desktop → "No battery" |
| Uptime | psutil | — |
| Foreground app (+ optional window title) | Win32 `GetForegroundWindow` | **Only if you enable it** in Settings → Privacy |

AMD/Intel GPU utilisation is not reported (no reliable, driver-independent API); it is shown as
unavailable rather than estimated.

## Install

1. Install Python 3.11+ from python.org (tick *Add python.exe to PATH*).
2. Copy the `laptop-agent` folder to the laptop (or clone the repo).
3. In DESKOS: **Settings → Devices → Pair**. Copy the command shown (the token is shown once).
4. In PowerShell, inside the `laptop-agent` folder, run that command, e.g.:
   ```powershell
   powershell -ExecutionPolicy Bypass -File installer\install.ps1 -Server https://deskos.example.com -Token da_...
   ```
   This installs to `%LOCALAPPDATA%\DESKOS\agent`, stores the token encrypted with Windows DPAPI
   (readable only by your Windows account) in `%APPDATA%\DESKOS\agent.json`, and registers a
   scheduled task *DESKOS Agent* that starts at sign-in and restarts if it stops. No admin needed.

Within a few seconds the Laptop Health slide shows **Live**.

### Without Python on the laptop

On a dev machine: `installer\build-exe.ps1` → `dist\deskos-agent.exe`. On the laptop:
```
deskos-agent.exe pair --server https://... --token da_...
deskos-agent.exe run
```
(Create a scheduled task for `deskos-agent.exe run` to autostart.)

## Use

- **Pause/resume** reporting: Settings → Devices → *pause*. While paused the agent sends only a
  heartbeat, no metrics.
- **App tracking** on/off and window titles: Settings → Privacy. *Clear app history* deletes it.
- **Disconnect** a laptop: Settings → Devices → *disconnect*. The token stops working immediately;
  the agent stops with "Device token rejected".
- **Uninstall:** `installer\uninstall.ps1`.
- Check what would be sent, without sending: `.venv\Scripts\python -m agent status`.
- Logs: `%APPDATA%\DESKOS\agent.log`.

## Network & security

- The agent makes an **outbound** WebSocket connection to `/ws/agent` (HTTPS → WSS). It opens no
  ports; no router or firewall changes needed, at home or in hosted mode.
- It authenticates with its device token on every connection. Tokens are stored hashed on the server.
- The server can only send a `config` frame. The agent reads four fields from it — `paused`,
  `interval` (clamped 2–60 s), `track_active_apps`, `store_window_titles` — and ignores everything
  else. **There is no command execution, file access or remote control of any kind.**
- Reconnects with exponential backoff (up to ~1 minute) after network loss or server restarts.

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Never connected" | Check `agent.log`; can the laptop open the DESKOS URL in a browser? |
| "Device token rejected" | Device was disconnected or re-paired; pair again. |
| CPU temp always n/a | Expected on most Windows laptops; vendor tools expose it via private drivers. |
| Agent not running after reboot | Task Scheduler → *DESKOS Agent* → Run; check it's enabled. |

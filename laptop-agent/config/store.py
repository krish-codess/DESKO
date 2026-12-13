"""Agent config: server URL + device token. On Windows the token is encrypted with DPAPI so only
this Windows user account can read it."""
import base64
import json
import os
import sys
from pathlib import Path


def config_path() -> Path:
    base = os.environ.get("DESKOS_AGENT_HOME") or (
        os.path.join(os.environ.get("APPDATA", ""), "DESKOS") if sys.platform == "win32" else os.path.expanduser("~/.config/deskos")
    )
    return Path(base) / "agent.json"


def _protect(token: str) -> str:
    if sys.platform == "win32":
        import win32crypt

        blob = win32crypt.CryptProtectData(token.encode(), "deskos-agent", None, None, None, 0)
        return "dpapi:" + base64.b64encode(blob).decode()
    return "plain:" + token


def _unprotect(stored: str) -> str:
    kind, _, data = stored.partition(":")
    if kind == "dpapi":
        import win32crypt

        return win32crypt.CryptUnprotectData(base64.b64decode(data), None, None, None, 0)[1].decode()
    return data


def save(server: str, token: str, path: Path | None = None) -> Path:
    path = path or config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"server": server.rstrip("/"), "token": _protect(token)}, indent=2))
    if sys.platform != "win32":
        os.chmod(path, 0o600)
    return path


def load(path: Path | None = None) -> tuple[str, str] | None:
    path = path or config_path()
    if not path.exists():
        return None
    data = json.loads(path.read_text())
    return data["server"], _unprotect(data["token"])

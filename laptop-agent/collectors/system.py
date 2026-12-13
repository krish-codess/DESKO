"""CPU, memory, disk, network, battery, uptime via psutil. Anything psutil can't read is None."""
import platform
import socket
import time

import psutil


class NetworkRate:
    """Bytes/second since the previous sample."""

    def __init__(self) -> None:
        self._last: tuple[float, int, int] | None = None

    def sample(self) -> dict:
        try:
            io = psutil.net_io_counters()
        except Exception:
            return {"sent_bps": None, "recv_bps": None, "sent_total": None, "recv_total": None, "connected": None}
        now = time.monotonic()
        sent_bps = recv_bps = None
        if self._last:
            t, s, r = self._last
            dt = max(now - t, 1e-6)
            sent_bps, recv_bps = max(0, io.bytes_sent - s) / dt, max(0, io.bytes_recv - r) / dt
        self._last = (now, io.bytes_sent, io.bytes_recv)
        try:
            up = any(st.isup for name, st in psutil.net_if_stats().items() if not name.lower().startswith(("loopback", "lo")))
        except Exception:
            up = None
        return {"sent_bps": sent_bps, "recv_bps": recv_bps, "sent_total": io.bytes_sent,
                "recv_total": io.bytes_recv, "connected": up}


def cpu(temp_c: float | None) -> dict:
    freq = None
    try:
        f = psutil.cpu_freq()
        freq = round(f.current, 0) if f else None
    except Exception:
        pass
    return {"percent": psutil.cpu_percent(interval=None), "cores": psutil.cpu_count(logical=True),
            "freq_mhz": freq, "temp_c": temp_c}


def memory() -> dict:
    m = psutil.virtual_memory()
    return {"percent": m.percent, "used": m.total - m.available, "total": m.total}


def disks() -> list[dict]:
    out = []
    for p in psutil.disk_partitions(all=False):
        if "cdrom" in p.opts or not p.fstype:
            continue
        try:
            u = psutil.disk_usage(p.mountpoint)
        except (PermissionError, OSError):
            continue  # removable drive with no media, etc.
        out.append({"mount": p.mountpoint[:60], "percent": u.percent, "used": u.used, "total": u.total})
    return out[:8]


def battery() -> dict | None:
    try:
        b = psutil.sensors_battery()
    except Exception:
        return None
    if b is None:
        return None  # desktop: no battery, not "0%"
    secs = b.secsleft if isinstance(b.secsleft, int) and b.secsleft >= 0 else None
    return {"percent": b.percent, "plugged": b.power_plugged, "secs_left": secs}


def uptime() -> int:
    return int(time.time() - psutil.boot_time())


def identity() -> dict:
    return {"hostname": socket.gethostname()[:120], "os": f"{platform.system()} {platform.release()}"[:120]}

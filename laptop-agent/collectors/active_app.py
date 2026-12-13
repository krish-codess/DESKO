"""Foreground application on Windows. Only called when the user enabled app tracking server-side."""
import sys

import psutil


def foreground(include_title: bool) -> dict | None:
    if sys.platform != "win32":
        return None
    try:
        import win32gui
        import win32process
    except ImportError:
        return None
    try:
        hwnd = win32gui.GetForegroundWindow()
        if not hwnd:
            return None
        _, pid = win32process.GetWindowThreadProcessId(hwnd)
        name = psutil.Process(pid).name()
        title = win32gui.GetWindowText(hwnd) if include_title else ""
        return {"app": name[:120], "title": title[:300]}
    except (psutil.Error, OSError, Exception):
        return None  # locked screen, elevated window, process just exited

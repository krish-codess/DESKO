from collectors import active_app, system
from collectors.gpu import Gpus
from collectors.temperature import CpuTemp


class Collector:
    """Builds one telemetry snapshot. Each sub-collector degrades to None/[] independently."""

    def __init__(self) -> None:
        self.net = system.NetworkRate()
        self.gpus = Gpus()
        self.temp = CpuTemp()
        system.psutil.cpu_percent(interval=None)  # prime: first call always returns 0.0
        self.net.sample()

    def snapshot(self, track_apps: bool, titles: bool) -> dict:
        snap = {
            **system.identity(),
            "uptime_s": system.uptime(),
            "cpu": system.cpu(self.temp.read()),
            "memory": system.memory(),
            "gpus": self.gpus.sample(),
            "disks": system.disks(),
            "network": self.net.sample(),
            "battery": system.battery(),
        }
        if track_apps:
            snap["active_app"] = active_app.foreground(titles)
        return snap

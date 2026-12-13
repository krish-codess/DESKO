"""CPU temperature, only where the OS actually exposes it.

Windows rarely exposes CPU package temperature without a vendor driver. We try psutil (Linux/BSD)
and the ACPI thermal zone over WMI (often needs admin and reports the motherboard zone).
If neither works, we report None — the dashboard shows "n/a", never a made-up number.
"""
import logging
import sys

import psutil

log = logging.getLogger("deskos.agent.temp")


class CpuTemp:
    def __init__(self) -> None:
        self._wmi = None
        self._wmi_failed = False

    def read(self) -> float | None:
        try:
            temps = psutil.sensors_temperatures()  # not implemented on Windows
            for key in ("coretemp", "k10temp", "cpu_thermal", "acpitz"):
                if temps.get(key):
                    return float(temps[key][0].current)
        except (AttributeError, OSError):
            pass
        return self._acpi() if sys.platform == "win32" else None

    def _acpi(self) -> float | None:
        if self._wmi_failed:
            return None
        try:
            if self._wmi is None:
                import pythoncom
                import win32com.client

                pythoncom.CoInitialize()
                self._wmi = win32com.client.GetObject(r"winmgmts:\\.\root\WMI")
            zones = self._wmi.ExecQuery("SELECT CurrentTemperature FROM MSAcpi_ThermalZoneTemperature")
            for z in zones:
                c = z.CurrentTemperature / 10.0 - 273.15  # tenths of Kelvin
                if 0 < c < 125:
                    return round(c, 1)
        except Exception as e:
            log.info("ACPI thermal zone unavailable (%s); temperature will be reported as n/a", e)
            self._wmi_failed = True
        return None

"""NVIDIA GPUs via NVML (nvidia-ml-py). Other vendors are not reported rather than guessed."""
import logging

log = logging.getLogger("deskos.agent.gpu")


class Gpus:
    def __init__(self) -> None:
        self.ok = False
        try:
            import pynvml

            pynvml.nvmlInit()
            self.nv = pynvml
            self.ok = True
        except Exception as e:  # no NVIDIA driver, or library missing
            log.info("NVML unavailable: %s", e)

    def sample(self) -> list[dict]:
        if not self.ok:
            return []
        nv, out = self.nv, []
        try:
            for i in range(nv.nvmlDeviceGetCount()):
                h = nv.nvmlDeviceGetHandleByIndex(i)
                g = {"name": _s(nv.nvmlDeviceGetName(h)), "percent": None, "mem_used": None, "mem_total": None, "temp_c": None}
                try:
                    g["percent"] = float(nv.nvmlDeviceGetUtilizationRates(h).gpu)
                except nv.NVMLError:
                    pass
                try:
                    mem = nv.nvmlDeviceGetMemoryInfo(h)
                    g["mem_used"], g["mem_total"] = int(mem.used), int(mem.total)
                except nv.NVMLError:
                    pass
                try:
                    g["temp_c"] = float(nv.nvmlDeviceGetTemperature(h, nv.NVML_TEMPERATURE_GPU))
                except nv.NVMLError:
                    pass
                out.append(g)
        except Exception as e:
            log.warning("GPU sample failed: %s", e)
        return out


def _s(v) -> str:
    return (v.decode() if isinstance(v, bytes) else str(v))[:120]

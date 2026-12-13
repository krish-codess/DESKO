import httpx

# Tests swap this for a client built on httpx.MockTransport.
_transport: httpx.BaseTransport | None = None


def client(**kw) -> httpx.Client:
    return httpx.Client(timeout=kw.pop("timeout", 10), transport=_transport, **kw)


def set_transport(t: httpx.BaseTransport | None) -> None:
    global _transport
    _transport = t

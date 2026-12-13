import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

# ponytail: in-process limiter; with multiple workers each has its own window. Move to Redis if scaled out.
_hits: dict[str, deque] = defaultdict(deque)


def limit(bucket: str, max_hits: int, per_seconds: int):
    def dep(request: Request) -> None:
        key = f"{bucket}:{request.client.host if request.client else '-'}"
        now = time.monotonic()
        q = _hits[key]
        while q and now - q[0] > per_seconds:
            q.popleft()
        if len(q) >= max_hits:
            raise HTTPException(429, "Too many attempts, slow down")
        q.append(now)

    return dep


def reset() -> None:
    _hits.clear()

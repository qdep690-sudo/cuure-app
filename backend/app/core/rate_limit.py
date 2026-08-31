from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response


@dataclass(frozen=True)
class RateLimitRule:
    method: str
    path_prefix: str
    limit: int
    window_seconds: int


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Simple in-memory fixed-window limiter for high-risk unauthenticated endpoints.

    This is process-local and best used as a safety net. Production-grade global
    throttling should still be enforced at the gateway/load-balancer.
    """

    def __init__(self, app, rules: list[RateLimitRule]):
        super().__init__(app)
        self._rules = rules
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded
        if request.client and request.client.host:
            return request.client.host
        return "unknown"

    def _matching_rule(self, method: str, path: str) -> RateLimitRule | None:
        for rule in self._rules:
            if method == rule.method and path.startswith(rule.path_prefix):
                return rule
        return None

    async def dispatch(self, request: Request, call_next) -> Response:
        method = request.method.upper()
        path = request.scope.get("path", request.url.path)
        rule = self._matching_rule(method, path)
        if not rule:
            return await call_next(request)

        now = time.time()
        key = f"{rule.method}:{rule.path_prefix}:{self._client_ip(request)}"

        with self._lock:
            entries = self._hits[key]
            cutoff = now - rule.window_seconds
            while entries and entries[0] <= cutoff:
                entries.popleft()

            if len(entries) >= rule.limit:
                retry_after = max(1, int(entries[0] + rule.window_seconds - now))
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please try again shortly."},
                    headers={"Retry-After": str(retry_after)},
                )

            entries.append(now)

        return await call_next(request)

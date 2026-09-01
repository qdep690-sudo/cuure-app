from __future__ import annotations

import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.core.logging_config import get_logger

logger = get_logger("http")


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """Log every API request with method, path, status, and duration."""

    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip noisy static asset chatter
        path = request.scope.get("path", request.url.path)
        if path.startswith("/assets") or path.endswith(
            (".js", ".css", ".png", ".jpg", ".ico", ".map", ".woff", ".woff2")
        ):
            return await call_next(request)

        request_id = uuid.uuid4().hex[:8]
        start = time.perf_counter()
        logger.info("[%s] -> %s %s", request_id, request.method, path)

        try:
            response = await call_next(request)
        except Exception:
            elapsed_ms = (time.perf_counter() - start) * 1000
            logger.exception(
                "[%s] FAIL %s %s failed after %.0fms",
                request_id,
                request.method,
                path,
                elapsed_ms,
            )
            raise

        elapsed_ms = (time.perf_counter() - start) * 1000
        logger.info(
            "[%s] <- %s %s %s (%.0fms)",
            request_id,
            request.method,
            path,
            response.status_code,
            elapsed_ms,
        )
        response.headers["X-Request-Id"] = request_id
        return response

import logging
import sys
from typing import Optional


def setup_logging(level: Optional[str] = None) -> logging.Logger:
    """Configure app-wide logging once at startup (works with uvicorn reload)."""
    log_level_name = (level or "INFO").upper()
    log_level = getattr(logging, log_level_name, logging.INFO)

    # Windows consoles often default to cp1252; avoid UnicodeEncodeError on logs.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass

    root = logging.getLogger()
    root.setLevel(log_level)

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
        datefmt="%H:%M:%S",
    )

    # Replace handlers so uvicorn doesn't leave us without a clear format
    stream = logging.StreamHandler(sys.stdout)
    stream.setLevel(log_level)
    stream.setFormatter(formatter)
    root.handlers.clear()
    root.addHandler(stream)

    # Align uvicorn loggers with the same format/level
    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uv = logging.getLogger(name)
        uv.handlers.clear()
        uv.setLevel(log_level)
        uv.propagate = True

    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)
    logging.getLogger("asyncio").setLevel(logging.WARNING)

    logger = logging.getLogger("cuure")
    logger.setLevel(log_level)
    logger.info("Logging configured (level=%s)", log_level_name)
    return logger


def get_logger(name: str) -> logging.Logger:
    """Return a namespaced logger: cuure.<name>."""
    return logging.getLogger(f"cuure.{name}")

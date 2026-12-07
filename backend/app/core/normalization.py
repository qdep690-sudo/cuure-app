def normalize_indian_phone(value: str | None) -> str:
    """Return the canonical ten-digit Indian subscriber number."""
    digits = "".join(ch for ch in str(value or "") if ch.isdigit())
    return digits[-10:] if len(digits) >= 10 else digits

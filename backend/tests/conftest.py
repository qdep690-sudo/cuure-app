import pytest

from app.core.config import settings


@pytest.fixture(autouse=True)
def isolated_medical_storage(tmp_path):
    """Keep test uploads out of backend/private-medical-storage.

    Restores the setting by hand rather than via `monkeypatch`, so this fixture doesn't change
    the teardown order of test modules that rely on their own `monkeypatch` usage.
    """
    original = settings.MEDICAL_STORAGE_ROOT
    settings.MEDICAL_STORAGE_ROOT = str(tmp_path / "medical-storage")
    try:
        yield
    finally:
        settings.MEDICAL_STORAGE_ROOT = original

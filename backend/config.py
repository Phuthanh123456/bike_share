"""Application settings loaded from environment variables and ``.env``.

Each machine runs the same backend with a different ``SITE_ID``. Values are
read once and cached; tests build their own :class:`Settings` instance.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Mapping

try:  # pragma: no cover - python-dotenv is a declared dependency
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover
    load_dotenv = None

PROJECT_ROOT = Path(__file__).resolve().parent.parent
VALID_SITE_IDS = (1, 2, 3)
SITE_NAMES = {1: "Site 1", 2: "Site 2", 3: "Site 3"}


def _env(environ: Mapping[str, str], name: str, default: str = "") -> str:
    value = environ.get(name, default)
    return value.strip() if isinstance(value, str) else default


def _env_int(environ: Mapping[str, str], name: str, default: int) -> int:
    raw = _env(environ, name)
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer, got {raw!r}") from exc


def _env_float(environ: Mapping[str, str], name: str, default: float) -> float:
    raw = _env(environ, name)
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be a number, got {raw!r}") from exc


def _env_url(environ: Mapping[str, str], name: str) -> str | None:
    value = _env(environ, name)
    if not value:
        return None
    return value.rstrip("/")


def _env_list(
    environ: Mapping[str, str], name: str, default: list[str]
) -> list[str]:
    raw = _env(environ, name)
    if not raw:
        return list(default)
    items = [item.strip().rstrip("/") for item in raw.split(",")]
    return [item for item in items if item] or list(default)


def table_names(site_id: int) -> dict[str, str]:
    """Physical table names for one Site."""

    if site_id not in VALID_SITE_IDS:
        raise ValueError(f"site_id must be one of {VALID_SITE_IDS}, got {site_id!r}")
    return {
        "station": f"STATION_{site_id}",
        "trip_a": f"TRIP_{site_id}A",
        "trip_b": f"TRIP_{site_id}B",
        "status": f"STATUS_{site_id}",
        "catalog": "STATION_CATALOG",
    }


@dataclass
class Settings:
    site_id: int
    oracle_user: str = ""
    oracle_password: str = ""
    oracle_host: str = "127.0.0.1"
    oracle_port: int = 1521
    oracle_service_name: str = ""
    app_host: str = "0.0.0.0"
    app_port: int = 8000
    site_urls: dict[int, str | None] = field(default_factory=dict)
    oracle_pool_min: int = 2
    oracle_pool_max: int = 10
    peer_timeout_seconds: float = 12.0
    peer_health_timeout_seconds: float = 2.0
    # Browser origins allowed to call this API (the dashboard dev server is
    # cross-origin). ``["*"]`` keeps the VPN demo simple; set
    # CORS_ALLOW_ORIGINS to a comma-separated list to restrict it.
    cors_allow_origins: list[str] = field(default_factory=lambda: ["*"])

    def __post_init__(self) -> None:
        if self.site_id not in VALID_SITE_IDS:
            raise ValueError(f"site_id must be one of {VALID_SITE_IDS}, got {self.site_id!r}")
        if self.oracle_port <= 0 or self.oracle_port > 65535:
            raise ValueError(f"oracle_port out of range: {self.oracle_port}")
        if self.oracle_pool_min < 0 or self.oracle_pool_max < 1:
            raise ValueError("Oracle pool sizes must be non-negative / positive")
        if self.oracle_pool_min > self.oracle_pool_max:
            raise ValueError("ORACLE_POOL_MIN cannot exceed ORACLE_POOL_MAX")
        for site_id in VALID_SITE_IDS:
            self.site_urls.setdefault(site_id, None)

    @classmethod
    def from_env(
        cls,
        environ: Mapping[str, str] | None = None,
        *,
        env_file: Path | None = None,
    ) -> "Settings":
        if environ is None:
            if load_dotenv is not None:
                load_dotenv(dotenv_path=env_file or PROJECT_ROOT / ".env", override=False)
            environ = os.environ

        site_id = _env_int(environ, "SITE_ID", 1)
        urls = {site_id_: _env_url(environ, f"SITE_{site_id_}_URL") for site_id_ in VALID_SITE_IDS}
        return cls(
            site_id=site_id,
            oracle_user=_env(environ, "ORACLE_USER"),
            oracle_password=_env(environ, "ORACLE_PASSWORD"),
            oracle_host=_env(environ, "ORACLE_HOST", "127.0.0.1"),
            oracle_port=_env_int(environ, "ORACLE_PORT", 1521),
            oracle_service_name=_env(environ, "ORACLE_SERVICE_NAME"),
            app_host=_env(environ, "APP_HOST", "0.0.0.0"),
            app_port=_env_int(environ, "APP_PORT", 8000),
            site_urls=urls,
            oracle_pool_min=_env_int(environ, "ORACLE_POOL_MIN", 2),
            oracle_pool_max=_env_int(environ, "ORACLE_POOL_MAX", 10),
            peer_timeout_seconds=_env_float(environ, "PEER_TIMEOUT_SECONDS", 12.0),
            peer_health_timeout_seconds=_env_float(environ, "PEER_HEALTH_TIMEOUT_SECONDS", 2.0),
            cors_allow_origins=_env_list(environ, "CORS_ALLOW_ORIGINS", ["*"]),
        )

    @property
    def dsn(self) -> str:
        return f"{self.oracle_host}:{self.oracle_port}/{self.oracle_service_name}"

    @property
    def tables(self) -> dict[str, str]:
        return table_names(self.site_id)

    def site_url(self, site_id: int) -> str | None:
        if site_id not in VALID_SITE_IDS:
            raise ValueError(f"site_id must be one of {VALID_SITE_IDS}, got {site_id!r}")
        return self.site_urls.get(site_id)


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings.from_env()
    return _settings


def reset_settings_cache() -> None:
    """Forget the cached settings (used by tests)."""

    global _settings
    _settings = None

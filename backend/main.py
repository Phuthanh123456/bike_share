"""Run one BikeShare Site backend: ``python -m backend.main``."""

from __future__ import annotations

import uvicorn

from backend.api.app import create_app
from backend.config import get_settings

app = create_app()


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        app,
        host=settings.app_host,
        port=settings.app_port,
    )


if __name__ == "__main__":
    main()

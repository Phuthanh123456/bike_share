"""Import one Site's CSV package into its local Oracle schema.

Usage::

    python -m scripts.import_data                 # Site from .env, data/Site_<id>
    python -m scripts.import_data --data-dir data/Site_3
"""

from __future__ import annotations

import argparse
from pathlib import Path

import oracledb

from backend.config import PROJECT_ROOT, Settings, get_settings, table_names
from scripts.dataset import COLUMNS, load_site_data
from scripts.ddl import connect

BATCH_SIZE = 1_000
DELETE_ORDER = ("status", "trip_b", "trip_a", "station", "catalog")
INSERT_ORDER = ("catalog", "station", "trip_a", "trip_b", "status")


def insert_sql(table: str, kind: str) -> str:
    columns = [column for column, _ in COLUMNS[kind]]
    placeholders = ", ".join(f":{position}" for position in range(1, len(columns) + 1))
    return f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({placeholders})"


def import_site(
    connection: oracledb.Connection,
    settings: Settings,
    data_dir: Path,
) -> dict[str, int]:
    names = table_names(settings.site_id)
    data = load_site_data(data_dir)

    cursor = connection.cursor()
    try:
        for kind in DELETE_ORDER:
            cursor.execute(f"DELETE FROM {names[kind]}")

        counts: dict[str, int] = {}
        for kind in INSERT_ORDER:
            records = data[kind]
            if records:
                cursor.executemany(insert_sql(names[kind], kind), records, batcherrors=False)
            counts[names[kind]] = len(records)
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()

    return counts


def default_data_dir(site_id: int) -> Path:
    """Prefer ``data/Site_<id>`` but accept a flat ``data/`` package too."""

    site_dir = PROJECT_ROOT / "data" / f"Site_{site_id}"
    return site_dir if site_dir.is_dir() else PROJECT_ROOT / "data"


def main() -> None:
    parser = argparse.ArgumentParser(description="Import Site CSV data into Oracle")
    parser.add_argument("--site-id", type=int, default=None)
    parser.add_argument("--data-dir", type=Path, default=None)
    args = parser.parse_args()

    settings = get_settings()
    if args.site_id is not None:
        settings.site_id = args.site_id

    data_dir = args.data_dir or default_data_dir(settings.site_id)
    connection = connect(settings)
    try:
        counts = import_site(connection, settings, data_dir)
    finally:
        connection.close()

    print(f"Site {settings.site_id}: imported from {data_dir}")
    for table, count in counts.items():
        print(f"  {table}: {count} rows")


if __name__ == "__main__":
    main()

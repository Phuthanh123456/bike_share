"""Post-import checks for one Site.

Usage::

    python -m scripts.verify_import

Exits with status 1 if any check fails.
"""

from __future__ import annotations

import argparse
import sys

import oracledb

from backend.config import Settings, get_settings, table_names
from scripts.ddl import connect


def scalar(connection: oracledb.Connection, sql: str) -> int:
    with connection.cursor() as cursor:
        cursor.execute(sql)
        return int(cursor.fetchone()[0])


def run_checks(connection: oracledb.Connection, settings: Settings) -> list[tuple[str, bool, str]]:
    names = table_names(settings.site_id)
    station = names["station"]
    trip_a = names["trip_a"]
    trip_b = names["trip_b"]
    status = names["status"]
    catalog = names["catalog"]

    counts = {
        name: scalar(connection, f"SELECT COUNT(*) FROM {name}")
        for name in (catalog, station, trip_a, trip_b, status)
    }

    checks: list[tuple[str, bool, str]] = []
    for name, count in counts.items():
        checks.append((f"{name} has rows", count > 0, f"{count} rows"))

    missing_in_b = scalar(
        connection,
        f"SELECT COUNT(*) FROM (SELECT trip_id FROM {trip_a} "
        f"MINUS SELECT trip_id FROM {trip_b})",
    )
    missing_in_a = scalar(
        connection,
        f"SELECT COUNT(*) FROM (SELECT trip_id FROM {trip_b} "
        f"MINUS SELECT trip_id FROM {trip_a})",
    )
    checks.append(
        (
            "TRIP A/B trip_id sets match",
            missing_in_b == 0 and missing_in_a == 0,
            f"{missing_in_b} only in A, {missing_in_a} only in B",
        )
    )
    checks.append(
        (
            "TRIP B row count equals TRIP A",
            counts[trip_a] == counts[trip_b],
            f"A={counts[trip_a]}, B={counts[trip_b]}",
        )
    )

    orphan_start = scalar(
        connection,
        f"SELECT COUNT(*) FROM {trip_a} t WHERE NOT EXISTS ("
        f"SELECT 1 FROM {station} s WHERE s.station_id = t.start_station_id)",
    )
    orphan_end = scalar(
        connection,
        f"SELECT COUNT(*) FROM {trip_a} t WHERE t.end_station_id IS NOT NULL "
        f"AND NOT EXISTS (SELECT 1 FROM {catalog} c WHERE c.station_id = t.end_station_id)",
    )
    checks.append(("Trip start_station_id has no orphans", orphan_start == 0, str(orphan_start)))
    checks.append(("Trip end_station_id has no orphans", orphan_end == 0, str(orphan_end)))

    duplicate_trip_a = scalar(
        connection,
        f"SELECT COUNT(*) - COUNT(DISTINCT trip_id) FROM {trip_a}",
    )
    checks.append(("TRIP A trip_id is unique", duplicate_trip_a == 0, str(duplicate_trip_a)))

    duplicate_catalog = scalar(
        connection,
        f"SELECT COUNT(*) - COUNT(DISTINCT station_id) FROM {catalog}",
    )
    checks.append(
        ("STATION_CATALOG station_id is unique", duplicate_catalog == 0, str(duplicate_catalog))
    )

    unknown_city = scalar(
        connection,
        f"SELECT COUNT(*) FROM {station} s WHERE s.city IS NOT NULL AND NOT EXISTS ("
        f"SELECT 1 FROM {catalog} c WHERE c.city = s.city)",
    )
    checks.append(
        ("Station cities exist in STATION_CATALOG", unknown_city == 0, str(unknown_city))
    )

    return checks


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify imported BikeShare data")
    parser.add_argument("--site-id", type=int, default=None)
    args = parser.parse_args()

    settings = get_settings()
    if args.site_id is not None:
        settings.site_id = args.site_id

    connection = connect(settings)
    try:
        checks = run_checks(connection, settings)
    finally:
        connection.close()

    failed = 0
    print(f"Site {settings.site_id} import verification")
    for name, passed, detail in checks:
        mark = "PASS" if passed else "FAIL"
        print(f"  [{mark}] {name}: {detail}")
        if not passed:
            failed += 1

    if failed:
        print(f"{failed} check(s) failed")
        sys.exit(1)
    print(f"All {len(checks)} checks passed")


if __name__ == "__main__":
    main()

"""Create the physical Oracle schema for one Site.

Usage::

    python -m scripts.ddl --site-id 1
    python -m scripts.ddl --site-id 1 --recreate
"""

from __future__ import annotations

import argparse

import oracledb

from backend.config import Settings, get_settings, table_names


def build_ddl(settings: Settings) -> list[str]:
    names = table_names(settings.site_id)
    station = names["station"]
    trip_a = names["trip_a"]
    trip_b = names["trip_b"]
    status = names["status"]
    catalog = names["catalog"]
    site = settings.site_id

    return [
        f"""
        CREATE TABLE {catalog} (
            station_id NUMBER(10) NOT NULL,
            city       VARCHAR2(50),
            CONSTRAINT PK_{catalog} PRIMARY KEY (station_id)
        )
        """,
        f"""
        CREATE TABLE {station} (
            station_id        NUMBER(10) NOT NULL,
            station_name      VARCHAR2(200),
            latitude          NUMBER(10, 6),
            longitude         NUMBER(10, 6),
            dock_count        NUMBER(10),
            city              VARCHAR2(50),
            installation_date DATE,
            CONSTRAINT PK_{station} PRIMARY KEY (station_id)
        )
        """,
        f"CREATE INDEX IDX_{station}_CITY ON {station} (city)",
        f"""
        CREATE TABLE {trip_a} (
            trip_id            NUMBER(12) NOT NULL,
            duration           NUMBER(10),
            start_date         TIMESTAMP,
            start_station_id   NUMBER(10),
            start_station_name VARCHAR2(200),
            end_date           TIMESTAMP,
            end_station_id     NUMBER(10),
            end_station_name   VARCHAR2(200),
            CONSTRAINT PK_{trip_a} PRIMARY KEY (trip_id),
            CONSTRAINT FK_{site}_TRIPA_START FOREIGN KEY (start_station_id)
                REFERENCES {station} (station_id),
            CONSTRAINT FK_{site}_TRIPA_END FOREIGN KEY (end_station_id)
                REFERENCES {catalog} (station_id)
        )
        """,
        f"CREATE INDEX IDX_{trip_a}_START ON {trip_a} (start_station_id)",
        f"""
        CREATE TABLE {trip_b} (
            trip_id           NUMBER(12) NOT NULL,
            bike_id           NUMBER(10),
            subscription_type VARCHAR2(50),
            zip_code          VARCHAR2(10),
            CONSTRAINT PK_{trip_b} PRIMARY KEY (trip_id),
            CONSTRAINT FK_{site}_TRIPB_A FOREIGN KEY (trip_id)
                REFERENCES {trip_a} (trip_id)
        )
        """,
        f"""
        CREATE TABLE {status} (
            station_id      NUMBER(10) NOT NULL,
            bikes_available NUMBER(10),
            docks_available NUMBER(10),
            recorded_at     TIMESTAMP,
            CONSTRAINT PK_{status} PRIMARY KEY (station_id, recorded_at),
            CONSTRAINT FK_{site}_STATUS_STATION FOREIGN KEY (station_id)
                REFERENCES {station} (station_id)
        )
        """,
        f"CREATE INDEX IDX_{status}_STATION ON {status} (station_id)",
    ]


DROP_ORDER = ("status", "trip_b", "trip_a", "station", "catalog")


def table_exists(connection: oracledb.Connection, table_name: str) -> bool:
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM user_tables WHERE table_name = :name",
            {"name": table_name.upper()},
        )
        return cursor.fetchone()[0] > 0


def create_schema(
    connection: oracledb.Connection,
    settings: Settings,
    *,
    recreate: bool = False,
) -> list[str]:
    """Create missing tables. Returns the statements that were executed."""

    names = table_names(settings.site_id)
    existing = {kind: table_exists(connection, name) for kind, name in names.items()}
    executed: list[str] = []

    if recreate:
        for kind in DROP_ORDER:
            name = names[kind]
            if not table_exists(connection, name):
                continue
            with connection.cursor() as cursor:
                cursor.execute(f"DROP TABLE {name} CASCADE CONSTRAINTS PURGE")
            executed.append(f"DROP TABLE {name}")
        existing = {kind: False for kind in names}

    if all(existing.values()):
        return executed

    if any(existing.values()):
        raise RuntimeError(
            "Partial schema exists. Re-run with --recreate to rebuild it cleanly."
        )

    for statement in build_ddl(settings):
        with connection.cursor() as cursor:
            cursor.execute(statement)
        executed.append(" ".join(statement.split())[:80])
    return executed


def connect(settings: Settings) -> oracledb.Connection:
    return oracledb.connect(
        user=settings.oracle_user,
        password=settings.oracle_password,
        dsn=settings.dsn,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Create BikeShare tables for one Site")
    parser.add_argument("--site-id", type=int, default=None)
    parser.add_argument("--recreate", action="store_true", help="drop existing tables first")
    args = parser.parse_args()

    settings = get_settings()
    if args.site_id is not None:
        settings.site_id = args.site_id

    connection = connect(settings)
    try:
        executed = create_schema(connection, settings, recreate=args.recreate)
        connection.commit()
    finally:
        connection.close()

    print(f"Site {settings.site_id}: {len(executed)} DDL statement(s) executed")
    for statement in executed:
        print(f"  - {statement}")


if __name__ == "__main__":
    main()

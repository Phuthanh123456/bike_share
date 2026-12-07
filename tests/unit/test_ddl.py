from backend.config import Settings
from scripts.ddl import build_ddl
from scripts.import_data import insert_sql


def test_ddl_creates_all_site_tables_and_indexes():
    settings = Settings(site_id=2)
    ddl = "\n".join(build_ddl(settings)).upper()

    for table in ("STATION_CATALOG", "STATION_2", "TRIP_2A", "TRIP_2B", "STATUS_2"):
        assert f"CREATE TABLE {table}" in ddl
    for column in ("CITY", "START_STATION_ID", "STATION_ID"):
        assert f"({column})" in ddl or f" {column} " in ddl
    assert "PRIMARY KEY" in ddl
    assert "FOREIGN KEY" in ddl
    assert "CREATE INDEX IDX_STATION_2_CITY" in ddl
    assert "CREATE INDEX IDX_TRIP_2A_START" in ddl


def test_insert_sql_uses_positional_binds_in_column_order():
    sql = insert_sql("STATION_1", "station")
    assert sql == (
        "INSERT INTO STATION_1 (station_id, station_name, latitude, longitude, "
        "dock_count, city, installation_date) VALUES (:1, :2, :3, :4, :5, :6, :7)"
    )

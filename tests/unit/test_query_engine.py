import asyncio
import sqlite3
import unittest

from backend.query_engine.parser import QueryError, parse
from backend.query_engine.planner import plan
from backend.query_engine.service import run


class QueryEngineTests(unittest.TestCase):
    def test_parser(self):
        self.assertEqual(parse("SELECT * FROM status;").table, "STATUS")
        for sql in ("DELETE FROM TRIP", "SELECT * FROM TRIP; SELECT * FROM STATUS",
                    "SELECT * FROM TRIP JOIN STATUS ON 1=1", "SELECT bogus FROM TRIP",
                    "SELECT * FROM TRIP_3A", "SELECT * FROM TRIP ORDER BY trip_id"):
            with self.subTest(sql=sql), self.assertRaises(QueryError):
                parse(sql)

    def test_localization_and_pruning(self):
        _, result = plan("SELECT zip_code FROM trip WHERE start_station_id = 8",
                         3, {8: "San Jose"})
        steps = result["execution_plan"]
        self.assertEqual(result["sites_accessed"], [2])
        self.assertEqual(len(steps["baseline"]["steps"]), 3)
        self.assertIn("JOIN TRIP_2B", steps["optimized"]["steps"][0]["sql"])
        self.assertEqual(steps["optimized"]["steps"][0]["params"], {"p0": 8})
        self.assertEqual(result["localized_tree"]["children"][0]["operator"], "select")
        roots = [result[key] for key in ("initial_tree", "initial_optimized_tree",
                                         "localized_tree", "optimized_tree")]
        self.assertEqual(len({node["id"] for node in roots}), 4)

    def test_conservative_cases(self):
        for clause in ("end_station_id = 8", "NOT (start_station_id = 8)",
                       "start_station_id = 8 OR duration > 0"):
            _, result = plan(f"SELECT trip_id FROM trip WHERE {clause}", 3, {8: "San Jose"})
            self.assertEqual(result["sites_accessed"], [1, 2, 3])
            self.assertTrue(all(part["fragment_id"].endswith("A") for part in result["fragments_accessed"]))
        _, result = plan("SELECT zip_code FROM trip", 3, {})
        self.assertTrue(all(part["fragment_id"].endswith("B") for part in result["fragments_accessed"]))
        _, result = plan("SELECT * FROM station_catalog", 3, {})
        self.assertEqual(result["sites_accessed"], [3])

    def test_benchmark_reconstructs_and_preserves_nulls_and_duplicates(self):
        with sqlite3.connect(":memory:") as db:
            for site in (1, 2, 3):
                db.executescript(f"""
                    CREATE TABLE TRIP_{site}A (
                        trip_id, duration, start_date, start_station_id, start_station_name,
                        end_date, end_station_id, end_station_name
                    );
                    CREATE TABLE TRIP_{site}B (trip_id, bike_id, subscription_type, zip_code);
                    INSERT INTO TRIP_{site}A VALUES
                        (1, 10, NULL, 8, NULL, NULL, NULL, NULL),
                        (2, 11, NULL, 8, NULL, NULL, NULL, NULL),
                        (3, 12, NULL, 8, NULL, NULL, NULL, NULL);
                    INSERT INTO TRIP_{site}B VALUES
                        (1, 1, 'Customer', '00123'), (2, 1, 'Customer', '00123'),
                        (3, 1, 'Customer', NULL);
                """)

            async def mock(site, sql, params):
                cursor = db.execute(sql, params)
                columns = [column[0] for column in cursor.description]
                rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
                return {"columns": columns, "rows": rows, "row_count": len(rows),
                        "network_bytes": 10, "remote_requests": 1}

            result = asyncio.run(run(
                "SELECT zip_code FROM trip WHERE duration > 5 AND "
                "NOT (zip_code = '999' OR duration = 0)", "benchmark", mock, 3, {},
            ))
            self.assertTrue(result["benchmark"]["results_equal"])
            self.assertEqual(result["rows"], [{"ZIP_CODE": "00123"}] * 6)
            self.assertEqual(result["metrics"]["network_bytes"], 20)

    def test_executor_failure(self):
        async def unavailable(site, sql, params):
            raise TimeoutError
        with self.assertRaises(QueryError) as error:
            asyncio.run(run("SELECT city FROM station", "query", unavailable, 3, {}))
        self.assertEqual(error.exception.status, 503)

    def test_station_city_negation(self):
        cases = {
            "NOT (city = 'San Jose')": [1, 3],
            "'San Francisco' <> city": [2, 3],
            "city != 'Mountain View'": [1, 2, 3],
            "NOT (city != 'Mountain View')": [3],
            "NOT (city = NULL)": [],
            "NOT (city = 'San Jose' OR dock_count = 10)": [1, 2, 3],
            "city != 'San Francisco' AND city != 'San Jose'": [3],
        }
        for condition, expected in cases.items():
            with self.subTest(condition=condition):
                _, result = plan(f"SELECT city FROM station WHERE {condition}", 3, {})
                self.assertEqual(result["sites_accessed"], expected)

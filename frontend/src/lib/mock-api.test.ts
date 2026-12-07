import { describe, expect, it } from "vitest";
import { createMockApiClient } from "./mock-api";
import { findPrunedNodes, walkTree } from "./query-trees";
import type { TreeNode } from "./types";

function labelsOfPrunedNodes(tree: TreeNode): string[] {
  return findPrunedNodes(tree).map((node) => node.label);
}

function collectFragmentIds(tree: TreeNode): string[] {
  const ids: string[] = [];
  walkTree(tree, (node) => {
    if (node.fragment_id) ids.push(node.fragment_id);
  });
  return ids;
}

describe("createMockApiClient", () => {
  const client = createMockApiClient({ latencyMs: 0 });

  it("reports three healthy Sites", async () => {
    const sites = await client.getSites();
    expect(sites.sites.map((site) => site.site_id)).toEqual([1, 2, 3]);
    expect(sites.sites.every((site) => site.status === "ok")).toBe(true);
  });

  it("exposes the four logical tables through /schema", async () => {
    const schema = await client.getSchema();
    expect(schema.tables.map((table) => table.name).sort()).toEqual([
      "STATION",
      "STATION_CATALOG",
      "STATUS",
      "TRIP",
    ]);
  });

  it("exposes all 15 physical tables through /fragments", async () => {
    const { fragments } = await client.getFragments();
    const physical = fragments
      .map((fragment) => `${fragment.fragment_id}@${fragment.site_id}`)
      .sort();
    expect(physical).toEqual(
      [
        "STATION_1@1",
        "STATION_2@2",
        "STATION_3@3",
        "STATION_CATALOG@1",
        "STATION_CATALOG@2",
        "STATION_CATALOG@3",
        "STATUS_1@1",
        "STATUS_2@2",
        "STATUS_3@3",
        "TRIP_1A@1",
        "TRIP_1B@1",
        "TRIP_2A@2",
        "TRIP_2B@2",
        "TRIP_3A@3",
        "TRIP_3B@3",
      ].sort(),
    );
  });

  it("returns San Jose rows only for a city predicate and prunes other Sites", async () => {
    const response = await client.query(
      "SELECT city FROM STATION WHERE city = 'San Jose'",
    );

    expect(response.columns).toEqual(["CITY"]);
    expect(response.rows.every((row) => row.CITY === "San Jose")).toBe(true);
    expect(response.row_count).toBe(response.rows.length);
    expect(response.sites_accessed).toEqual([2]);

    const prunedLabels = labelsOfPrunedNodes(response.optimized_tree);
    expect(prunedLabels.join(" ")).toContain("STATION_1");
    expect(prunedLabels.join(" ")).toContain("STATION_3");
    expect(prunedLabels.join(" ")).not.toContain("STATION_2");
  });

  it("keeps Sites 1 and 3 for a negated city predicate", async () => {
    const response = await client.query(
      "SELECT city FROM STATION WHERE NOT city = 'San Jose'",
    );

    expect(response.rows.every((row) => row.CITY !== "San Jose")).toBe(true);
    expect(response.sites_accessed.sort()).toEqual([1, 3]);
  });

  it("returns every fragment for an unqualified SELECT", async () => {
    const response = await client.query("SELECT * FROM STATION");

    expect(response.sites_accessed.sort()).toEqual([1, 2, 3]);
    expect(collectFragmentIds(response.optimized_tree).sort()).toEqual([
      "STATION_1",
      "STATION_2",
      "STATION_3",
    ]);
  });

  it("projects only the requested columns", async () => {
    const response = await client.query(
      "SELECT station_id, city FROM STATION",
    );

    expect(response.columns).toEqual(["STATION_ID", "CITY"]);
    expect(Object.keys(response.rows[0])).toEqual(["STATION_ID", "CITY"]);
  });

  it("returns empty rows and null metrics for /explain", async () => {
    const response = await client.explain("SELECT * FROM STATION");

    expect(response.rows).toEqual([]);
    expect(response.row_count).toBe(0);
    expect(response.metrics).toEqual({
      execution_time_ms: null,
      network_bytes: null,
      remote_requests: null,
    });
  });

  it("returns a comparable baseline and optimized benchmark", async () => {
    const response = await client.benchmark("SELECT * FROM STATION");

    expect(response.benchmark).toBeDefined();
    const benchmark = response.benchmark!;
    expect(benchmark.results_equal).toBe(true);
    expect(benchmark.optimized.row_count).toBe(benchmark.baseline.row_count);
    expect(benchmark.optimized.network_bytes!).toBeLessThan(
      benchmark.baseline.network_bytes!,
    );
    expect(benchmark.optimized.remote_requests!).toBeLessThan(
      benchmark.baseline.remote_requests!,
    );
  });

  it("rejects DML with UNSUPPORTED_SQL", async () => {
    await expect(client.query("DELETE FROM STATION")).rejects.toMatchObject({
      code: "UNSUPPORTED_SQL",
      status: 422,
    });
  });

  it("rejects unknown tables with UNKNOWN_TABLE", async () => {
    await expect(client.query("SELECT * FROM RIDER")).rejects.toMatchObject({
      code: "UNKNOWN_TABLE",
      status: 422,
    });
  });

  it("rejects client-side JOINs with UNSUPPORTED_SQL", async () => {
    await expect(
      client.query("SELECT * FROM STATION JOIN TRIP ON STATION.station_id = 1"),
    ).rejects.toMatchObject({ code: "UNSUPPORTED_SQL", status: 422 });
  });

  it("rejects multiple statements with INVALID_SQL", async () => {
    await expect(
      client.query("SELECT * FROM STATION; SELECT * FROM TRIP"),
    ).rejects.toMatchObject({ code: "INVALID_SQL" });
  });
});

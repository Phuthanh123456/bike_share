import { describe, expect, it, vi } from "vitest";
import {
  ApiRequestError,
  DEFAULT_API_URL,
  createApiClient,
  isApiErrorEnvelope,
  joinUrl,
  normalizeSchemaResponse,
  resolveSiteBaseUrl,
  toAppError,
} from "./api";
import type { QueryResponse, SitesResponse } from "./types";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function makeFetch(body: unknown = { ok: true }) {
  return vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(body));
}

describe("resolveSiteBaseUrl", () => {
  it("reads the per-site environment variable", () => {
    expect(
      resolveSiteBaseUrl(2, { VITE_API_URL_2: "http://10.0.0.2:8000" }),
    ).toBe("http://10.0.0.2:8000");
  });

  it("strips trailing slashes", () => {
    expect(
      resolveSiteBaseUrl(3, { VITE_API_URL_3: "http://10.0.0.3:8000///" }),
    ).toBe("http://10.0.0.3:8000");
  });

  it("falls back to the local default when unset or blank", () => {
    expect(resolveSiteBaseUrl(1, {})).toBe(DEFAULT_API_URL);
    expect(resolveSiteBaseUrl(1, { VITE_API_URL_1: "   " })).toBe(
      DEFAULT_API_URL,
    );
  });
});

describe("joinUrl", () => {
  it("joins base and path with exactly one slash", () => {
    expect(joinUrl("http://host:8000", "/query")).toBe(
      "http://host:8000/query",
    );
    expect(joinUrl("http://host:8000/", "query")).toBe(
      "http://host:8000/query",
    );
  });
});

describe("isApiErrorEnvelope", () => {
  it("accepts the documented error shape", () => {
    expect(
      isApiErrorEnvelope({
        error: { code: "INVALID_SQL", message: "bad sql" },
      }),
    ).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isApiErrorEnvelope(null)).toBe(false);
    expect(isApiErrorEnvelope({ message: "x" })).toBe(false);
    expect(isApiErrorEnvelope({ error: { code: 1 } })).toBe(false);
  });
});

describe("normalizeSchemaResponse", () => {
  it("maps the backend's singular foreign key shape", () => {
    const normalized = normalizeSchemaResponse({
      tables: [
        {
          name: "TRIP",
          columns: [{ name: "trip_id", type: "NUMBER" }],
          primary_key: ["trip_id"],
          foreign_keys: [
            {
              column: "start_station_id",
              table: "STATION",
              references_column: "station_id",
            },
          ],
        },
      ],
    });

    expect(normalized.tables[0].foreign_keys).toEqual([
      {
        columns: ["start_station_id"],
        references_table: "STATION",
        references_columns: ["station_id"],
      },
    ]);
  });

  it("keeps the plural mock shape intact", () => {
    const normalized = normalizeSchemaResponse({
      tables: [
        {
          name: "STATUS",
          columns: [{ name: "station_id", type: "NUMBER" }],
          primary_key: ["station_id", "recorded_at"],
          foreign_keys: [
            {
              columns: ["station_id"],
              references_table: "STATION",
              references_columns: ["station_id"],
            },
          ],
        },
      ],
    });

    expect(normalized.tables[0].foreign_keys[0]).toEqual({
      columns: ["station_id"],
      references_table: "STATION",
      references_columns: ["station_id"],
    });
  });

  it("tolerates missing key lists instead of crashing the panel", () => {
    const normalized = normalizeSchemaResponse({
      tables: [{ name: "STATION", columns: [] }],
    });

    expect(normalized.tables[0]).toEqual({
      name: "STATION",
      columns: [],
      primary_key: [],
      foreign_keys: [],
    });
  });

  it("is applied by the API client when reading /schema", async () => {
    const fetchImpl = makeFetch({
      tables: [
        {
          name: "STATION_CATALOG",
          columns: [{ name: "station_id", type: "NUMBER" }],
          primary_key: ["station_id"],
          foreign_keys: [],
        },
      ],
    });
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const schema = await client.getSchema();

    expect(schema.tables[0].primary_key).toEqual(["station_id"]);
    expect(schema.tables[0].foreign_keys).toEqual([]);
  });
});

describe("createApiClient", () => {
  it("issues a GET to /sites and returns the parsed body", async () => {
    const payload: SitesResponse = {
      sites: [{ site_id: 1, status: "ok" }],
    };
    const fetchImpl = makeFetch(payload);
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const result = await client.getSites();

    expect(result).toEqual(payload);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://host:8000/sites");
    expect(init?.method ?? "GET").toBe("GET");
  });

  it("posts SQL as JSON to /query", async () => {
    const fetchImpl = makeFetch({ columns: [], rows: [], row_count: 0 });
    const client = createApiClient({
      baseUrl: "http://host:8000/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client.query("SELECT * FROM STATION");

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://host:8000/query");
    expect(init).toMatchObject({
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sql: "SELECT * FROM STATION" }),
    });
  });

  it.each([
    ["explain", "/explain"],
    ["benchmark", "/benchmark"],
  ] as const)("posts SQL to %s", async (method, path) => {
    const fetchImpl = makeFetch({});
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client[method]("SELECT 1 FROM STATION");

    expect(fetchImpl.mock.calls[0][0]).toBe(`http://host:8000${path}`);
  });

  it("raises a typed error carrying the documented error code", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(
        {
          error: {
            code: "UNKNOWN_COLUMN",
            message: "column not in schema",
            details: { column: "nope" },
          },
        },
        { status: 422 },
      ),
    );
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.query("SELECT nope FROM STATION")).rejects.toMatchObject(
      {
        name: "ApiRequestError",
        code: "UNKNOWN_COLUMN",
        status: 422,
        message: "column not in schema",
        details: { column: "nope" },
      },
    );
  });

  it("falls back to an HTTP_ERROR code when the body is not an envelope", async () => {
    const fetchImpl = vi.fn(async () => new Response("oops", { status: 503 }));
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.getHealth()).rejects.toMatchObject({
      code: "HTTP_ERROR",
      status: 503,
    });
  });

  it("maps a transport failure to NETWORK_ERROR", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const client = createApiClient({
      baseUrl: "http://host:8000",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.getSchema()).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });
});

describe("toAppError", () => {
  it("passes through an ApiRequestError", () => {
    const error = new ApiRequestError({
      code: "SITE_UNAVAILABLE",
      message: "peer down",
      status: 503,
      details: { site_id: 2 },
    });

    expect(toAppError(error)).toEqual({
      code: "SITE_UNAVAILABLE",
      message: "peer down",
      status: 503,
      details: { site_id: 2 },
    });
  });

  it("wraps a generic Error as UNKNOWN_ERROR", () => {
    expect(toAppError(new Error("boom"))).toMatchObject({
      code: "UNKNOWN_ERROR",
      message: "boom",
    });
  });

  it("wraps unknown values", () => {
    expect(toAppError("weird")).toMatchObject({ code: "UNKNOWN_ERROR" });
  });
});

describe("query response fixture guard", () => {
  it("keeps the contract fields the dashboard relies on", () => {
    // Compile-time check: this object must satisfy QueryResponse.
    const response: QueryResponse = {
      initial_tree: {
        id: "n1",
        operator: "select",
        label: "city = 'San Jose'",
        children: [],
        site_id: null,
      },
      initial_optimized_tree: {
        id: "n2",
        operator: "select",
        label: "city = 'San Jose'",
        children: [],
        site_id: null,
      },
      localized_tree: {
        id: "n3",
        operator: "union_all",
        label: "STATION",
        children: [],
        site_id: null,
      },
      optimized_tree: {
        id: "n4",
        operator: "union_all",
        label: "STATION",
        children: [],
        site_id: null,
      },
      execution_plan: { baseline: { steps: [] }, optimized: { steps: [] } },
      columns: ["CITY"],
      rows: [{ CITY: "San Jose" }],
      row_count: 1,
      sites_accessed: [2],
      fragments_accessed: [{ site_id: 2, fragment_id: "STATION_2" }],
      metrics: {
        execution_time_ms: 12,
        network_bytes: 256,
        remote_requests: 1,
      },
    };

    expect(response.row_count).toBe(response.rows.length);
  });
});

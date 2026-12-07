import { ApiRequestError, type ApiClient } from "./api";
import {
  CITY_TO_SITE,
  MOCK_BENCHMARK,
  MOCK_EXPLAIN,
  MOCK_FRAGMENTS,
  MOCK_SCHEMA,
  MOCK_SITES,
  TABLE_DATASETS,
  buildStationTrees,
} from "@/mocks/fixtures";
import type {
  FragmentsResponse,
  QueryResponse,
  SchemaResponse,
  SiteId,
  SitesResponse,
  TreeNode,
} from "./types";

export interface MockApiOptions {
  /** Simulated network latency in ms. Use 0 in tests. */
  latencyMs?: number;
  /** Coordinator Site used for local-vs-remote accounting. */
  siteId?: SiteId;
}

export interface MockApiClient extends ApiClient {
  readonly isMock: true;
  readonly latencyMs: number;
}

export function isMockApiClient(client: ApiClient): client is MockApiClient {
  return (client as Partial<MockApiClient>).isMock === true;
}

const ALLOWED_TABLES = Object.keys(TABLE_DATASETS);

const DML_PATTERN =
  /\b(insert|update|delete|drop|alter|create|truncate|merge|grant|revoke)\b/i;

interface ParsedQuery {
  table: string;
  columns: string[];
  cityFilter: { op: "=" | "!="; value: string } | null;
}

function invalidSql(message: string): ApiRequestError {
  return new ApiRequestError({ code: "INVALID_SQL", message, status: 400 });
}

function unsupportedSql(message: string): ApiRequestError {
  return new ApiRequestError({
    code: "UNSUPPORTED_SQL",
    message,
    status: 422,
  });
}

/** Small SQL subset parser: SELECT <columns> FROM <table> [WHERE city ...]. */
function parseSql(sql: string): ParsedQuery {
  const trimmed = sql.trim();
  if (!trimmed) throw invalidSql("SQL is empty.");

  const withoutTrailing = trimmed.replace(/;\s*$/, "");
  if (withoutTrailing.includes(";")) {
    throw invalidSql("Only a single statement is supported.");
  }
  if (!/^select\b/i.test(withoutTrailing)) {
    throw unsupportedSql("Only SELECT statements are supported by the MVP.");
  }
  if (DML_PATTERN.test(withoutTrailing)) {
    throw unsupportedSql("DDL and DML are not supported by the MVP.");
  }
  if (/\bjoin\b/i.test(withoutTrailing)) {
    throw unsupportedSql(
      "Client-side JOINs are impossible in the MVP: TRIP A/B is joined inside each Site.",
    );
  }

  const match =
    /^select\s+([\s\S]+?)\s+from\s+([a-z_][a-z0-9_]*)(?:\s+where\s+([\s\S]+))?$/i.exec(
      withoutTrailing,
    );
  if (!match) throw invalidSql("Expected SELECT ... FROM ... [WHERE ...].");

  const [, columnsPart, tableRaw, wherePart] = match;
  const table = tableRaw.toUpperCase();
  const dataset = TABLE_DATASETS[table];
  if (!dataset || !ALLOWED_TABLES.includes(table)) {
    throw new ApiRequestError({
      code: "UNKNOWN_TABLE",
      message: `Table ${tableRaw} is not in the global schema.`,
      status: 422,
    });
  }

  let columns: string[];
  if (columnsPart.trim() === "*") {
    columns = [...dataset.columns];
  } else {
    columns = columnsPart
      .split(",")
      .map((column) => column.trim().toUpperCase())
      .filter(Boolean);
    const unknown = columns.find((column) => !dataset.columns.includes(column));
    if (unknown) {
      throw new ApiRequestError({
        code: "UNKNOWN_COLUMN",
        message: `Column ${unknown} is not in ${table}.`,
        status: 422,
      });
    }
  }

  let cityFilter: ParsedQuery["cityFilter"] = null;
  if (wherePart) {
    if (table !== "STATION") {
      throw unsupportedSql(
        "The mock server only implements WHERE on STATION.city.",
      );
    }
    const where = wherePart.trim();
    const negated = /^not\s+city\s*=\s*'([^']*)'$/i.exec(where);
    const notEqual = /^city\s*(?:!=|<>)\s*'([^']*)'$/i.exec(where);
    const equal = /^city\s*=\s*'([^']*)'$/i.exec(where);

    if (negated) cityFilter = { op: "!=", value: negated[1] };
    else if (notEqual) cityFilter = { op: "!=", value: notEqual[1] };
    else if (equal) cityFilter = { op: "=", value: equal[1] };
    else {
      throw unsupportedSql(
        `The mock server only implements city = / != predicates; got: ${where}`,
      );
    }
  }

  return { table, columns, cityFilter };
}

function sitesForFilter(filter: ParsedQuery["cityFilter"]): SiteId[] {
  if (!filter) return [1, 2, 3];

  const matching = new Set<SiteId>();
  for (const [city, site] of Object.entries(CITY_TO_SITE)) {
    if (city.toLowerCase() === filter.value.toLowerCase()) matching.add(site);
  }

  if (filter.op === "=") return [...matching].sort();
  return ([1, 2, 3] as SiteId[]).filter((site) => !matching.has(site));
}

function predicateLabel(filter: ParsedQuery["cityFilter"]): string | null {
  if (!filter) return null;
  return `${filter.op === "!=" ? "NOT " : ""}city = '${filter.value}'`;
}

function projectRows(
  table: string,
  columns: string[],
  filter: ParsedQuery["cityFilter"],
): Array<Record<string, unknown>> {
  let rows = TABLE_DATASETS[table].rows;
  if (filter) {
    const target = filter.value.toLowerCase();
    rows = rows.filter((row) => {
      const city = String(row.CITY ?? "").toLowerCase();
      return filter.op === "=" ? city === target : city !== target;
    });
  }
  return rows.map((row) =>
    Object.fromEntries(columns.map((column) => [column, row[column] ?? null])),
  );
}

interface NonStationFragment {
  id: string;
  site: SiteId;
}

const NON_STATION_FRAGMENTS: Record<string, NonStationFragment[]> = {
  TRIP: ([1, 2, 3] as SiteId[]).flatMap((site) => [
    { id: `TRIP_${site}A`, site },
    { id: `TRIP_${site}B`, site },
  ]),
  STATUS: ([1, 2, 3] as SiteId[]).map((site) => ({
    id: `STATUS_${site}`,
    site,
  })),
  STATION_CATALOG: ([1, 2, 3] as SiteId[]).map((site) => ({
    id: "STATION_CATALOG",
    site,
  })),
};

function genericTrees(table: string): Pick<
  QueryResponse,
  | "initial_tree"
  | "initial_optimized_tree"
  | "localized_tree"
  | "optimized_tree"
> {
  const initial: TreeNode = {
    id: "generic-project",
    operator: "project",
    label: "*",
    site_id: null,
    children: [
      {
        id: "generic-select",
        operator: "select",
        label: "TRUE",
        site_id: null,
        children: [
          {
            id: "generic-relation",
            operator: "relation",
            label: table,
            site_id: null,
            children: [],
          },
        ],
      },
    ],
  };

  const fragments = NON_STATION_FRAGMENTS[table] ?? [];
  const localized: TreeNode = {
    id: "generic-localized-union",
    operator: "union_all",
    label: `${table} fragments`,
    site_id: null,
    children: fragments.map((fragment, index) => ({
      id: `generic-localized-${fragment.id}-${index}`,
      operator: "relation",
      label: fragment.id,
      fragment_id: fragment.id,
      site_id: fragment.site,
      children: [],
    })),
  };

  return {
    initial_tree: initial,
    initial_optimized_tree: initial,
    localized_tree: localized,
    optimized_tree: localized,
  };
}

function buildQueryResponse(sql: string): QueryResponse {
  const parsed = parseSql(sql);
  const sites = parsed.cityFilter ? sitesForFilter(parsed.cityFilter) : [1, 2, 3];
  const rows = projectRows(parsed.table, parsed.columns, parsed.cityFilter);
  const trees =
    parsed.table === "STATION"
      ? buildStationTrees({
          predicateLabel: predicateLabel(parsed.cityFilter),
          prunedSites: ([1, 2, 3] as SiteId[]).filter(
            (site) => !sites.includes(site),
          ),
        })
      : genericTrees(parsed.table);

  const isStation = parsed.table === "STATION";
  const fragmentsAccessed = isStation
    ? sites.map((site) => ({
        site_id: site,
        fragment_id: `STATION_${site}`,
      }))
    : [];

  const networkBytes = rows.length * 96 + 128 + sites.length * 64;

  return {
    ...trees,
    execution_plan: {
      baseline: {
        steps: [
          {
            id: "baseline-scan",
            title: "Read every candidate fragment",
            description: `Scan ${isStation ? "STATION_1..3" : parsed.table} in full, then filter at the coordinator.`,
            action: "scan",
          },
          {
            id: "baseline-filter",
            title: "Filter and project at coordinator",
            description: "Transfer all rows before applying the predicate.",
            action: "filter",
          },
        ],
      },
      optimized: {
        steps: [
          {
            id: "optimized-plan",
            title: "Plan the localized tree",
            description: `Access ${sites.length} Site(s): ${sites.join(", ")}.`,
            action: "localize",
          },
          {
            id: "optimized-pushdown",
            title: "Push predicate and projection",
            description:
              "Send only the needed columns and predicate to each selected Site.",
            action: "pushdown",
          },
        ],
      },
    },
    columns: parsed.columns,
    rows,
    row_count: rows.length,
    sites_accessed: sites,
    fragments_accessed: fragmentsAccessed,
    metrics: {
      execution_time_ms: Math.round((8 + sites.length * 3.4) * 10) / 10,
      network_bytes: networkBytes,
      remote_requests: Math.max(0, sites.length - 1),
    },
  };
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createMockApiClient(
  options: MockApiOptions = {},
): MockApiClient {
  const latencyMs = options.latencyMs ?? 0;

  async function respond<T>(factory: () => T): Promise<T> {
    await delay(latencyMs);
    return factory();
  }

  return {
    isMock: true,
    latencyMs,
    baseUrl: "mock://bikeshare",
    getHealth: () => respond(() => ({ status: "ok", site_id: 2 })),
    getDbHealth: () => respond(() => ({ site_id: 2, status: "ok" })),
    getSites: (): Promise<SitesResponse> => respond(() => MOCK_SITES),
    getSchema: (): Promise<SchemaResponse> => respond(() => MOCK_SCHEMA),
    getFragments: (): Promise<FragmentsResponse> =>
      respond(() => MOCK_FRAGMENTS),
    explain: (sql) =>
      respond<QueryResponse>(() => {
        const response = buildQueryResponse(sql);
        return {
          ...response,
          rows: [],
          row_count: 0,
          sites_accessed: [],
          fragments_accessed: [],
          metrics: {
            execution_time_ms: null,
            network_bytes: null,
            remote_requests: null,
          },
        };
      }),
    query: (sql) => respond<QueryResponse>(() => buildQueryResponse(sql)),
    benchmark: (sql) =>
      respond<QueryResponse>(() => {
        const response = buildQueryResponse(sql);
        const optimizedBytes = response.metrics.network_bytes ?? 0;
        return {
          ...response,
          benchmark: {
            baseline: {
              execution_time_ms:
                Math.round(((response.metrics.execution_time_ms ?? 0) * 3.2 + 24.7) * 10) / 10,
              network_bytes: response.row_count * 240 + 4096,
              remote_requests: 6,
              row_count: response.row_count,
            },
            optimized: {
              execution_time_ms: response.metrics.execution_time_ms,
              network_bytes: optimizedBytes,
              remote_requests: response.metrics.remote_requests,
              row_count: response.row_count,
            },
            results_equal: true,
          },
        };
      }),
  };
}

/** Explicit fixtures for stories / non-client uses. */
export const mockFixtures = {
  sites: MOCK_SITES,
  schema: MOCK_SCHEMA,
  fragments: MOCK_FRAGMENTS,
  explain: MOCK_EXPLAIN,
  benchmark: MOCK_BENCHMARK,
};

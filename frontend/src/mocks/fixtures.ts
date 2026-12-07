import type {
  FragmentsResponse,
  QueryResponse,
  SchemaResponse,
  SitesResponse,
  TreeNode,
} from "@/lib/types";

/**
 * Mock data mirrors `docs/api-contract.md` and `docs/data-schema.md`.
 * It exists only to develop and test the UI before the backend is ready.
 * Mock numbers are NOT experiment results - see `project_rules.md`.
 */

export const STATION_COLUMNS = [
  "STATION_ID",
  "STATION_NAME",
  "LATITUDE",
  "LONGITUDE",
  "DOCK_COUNT",
  "CITY",
  "INSTALLATION_DATE",
] as const;

export const STATION_ROWS: Array<Record<string, unknown>> = [
  {
    STATION_ID: 2,
    STATION_NAME: "San Francisco Caltrain (Townsend at 4th)",
    LATITUDE: 37.7766,
    LONGITUDE: -122.395,
    DOCK_COUNT: 19,
    CITY: "San Francisco",
    INSTALLATION_DATE: "2013-08-23",
  },
  {
    STATION_ID: 3,
    STATION_NAME: "San Francisco Caltrain 2 (330 Townsend)",
    LATITUDE: 37.7766,
    LONGITUDE: -122.3955,
    DOCK_COUNT: 19,
    CITY: "San Francisco",
    INSTALLATION_DATE: "2013-08-23",
  },
  {
    STATION_ID: 5,
    STATION_NAME: "Powell Street BART",
    LATITUDE: 37.7843,
    LONGITUDE: -122.4078,
    DOCK_COUNT: 15,
    CITY: "San Francisco",
    INSTALLATION_DATE: "2013-08-21",
  },
  {
    STATION_ID: 61,
    STATION_NAME: "San Jose Diridon Caltrain Station",
    LATITUDE: 37.3297,
    LONGITUDE: -121.9026,
    DOCK_COUNT: 27,
    CITY: "San Jose",
    INSTALLATION_DATE: "2013-08-06",
  },
  {
    STATION_ID: 62,
    STATION_NAME: "San Jose Civic Center",
    LATITUDE: 37.3307,
    LONGITUDE: -121.8893,
    DOCK_COUNT: 15,
    CITY: "San Jose",
    INSTALLATION_DATE: "2013-08-05",
  },
  {
    STATION_ID: 70,
    STATION_NAME: "Mountain View Caltrain Station",
    LATITUDE: 37.3943,
    LONGITUDE: -122.0763,
    DOCK_COUNT: 23,
    CITY: "Mountain View",
    INSTALLATION_DATE: "2013-08-05",
  },
  {
    STATION_ID: 71,
    STATION_NAME: "Palo Alto Caltrain Station",
    LATITUDE: 37.4436,
    LONGITUDE: -122.1653,
    DOCK_COUNT: 19,
    CITY: "Palo Alto",
    INSTALLATION_DATE: "2013-08-05",
  },
  {
    STATION_ID: 72,
    STATION_NAME: "Redwood City Caltrain Station",
    LATITUDE: 37.4859,
    LONGITUDE: -122.2321,
    DOCK_COUNT: 15,
    CITY: "Redwood City",
    INSTALLATION_DATE: "2013-08-05",
  },
];

export const TRIP_COLUMNS = [
  "TRIP_ID",
  "DURATION",
  "START_DATE",
  "START_STATION_ID",
  "START_STATION_NAME",
  "END_DATE",
  "END_STATION_ID",
  "END_STATION_NAME",
  "BIKE_ID",
  "SUBSCRIPTION_TYPE",
  "ZIP_CODE",
] as const;

export const TRIP_ROWS: Array<Record<string, unknown>> = [
  {
    TRIP_ID: 4576,
    DURATION: 862,
    START_DATE: "2013-08-29 08:18:00",
    START_STATION_ID: 61,
    START_STATION_NAME: "San Jose Diridon Caltrain Station",
    END_DATE: "2013-08-29 08:32:22",
    END_STATION_ID: 62,
    END_STATION_NAME: "San Jose Civic Center",
    BIKE_ID: 620,
    SUBSCRIPTION_TYPE: "Subscriber",
    ZIP_CODE: "95112",
  },
  {
    TRIP_ID: 4577,
    DURATION: 1290,
    START_DATE: "2013-08-29 09:02:00",
    START_STATION_ID: 2,
    START_STATION_NAME: "San Francisco Caltrain (Townsend at 4th)",
    END_DATE: "2013-08-29 09:23:30",
    END_STATION_ID: 5,
    END_STATION_NAME: "Powell Street BART",
    BIKE_ID: 391,
    SUBSCRIPTION_TYPE: "Subscriber",
    ZIP_CODE: null,
  },
  {
    TRIP_ID: 4578,
    DURATION: 415,
    START_DATE: "2013-08-29 10:41:00",
    START_STATION_ID: 70,
    START_STATION_NAME: "Mountain View Caltrain Station",
    END_DATE: "2013-08-29 10:47:55",
    END_STATION_ID: 71,
    END_STATION_NAME: "Palo Alto Caltrain Station",
    BIKE_ID: 714,
    SUBSCRIPTION_TYPE: "Customer",
    ZIP_CODE: "94041",
  },
];

export const STATUS_COLUMNS = [
  "STATION_ID",
  "BIKES_AVAILABLE",
  "DOCKS_AVAILABLE",
  "RECORDED_AT",
] as const;

export const STATUS_ROWS: Array<Record<string, unknown>> = [
  {
    STATION_ID: 61,
    BIKES_AVAILABLE: 7,
    DOCKS_AVAILABLE: 20,
    RECORDED_AT: "2013-08-29 08:00:00",
  },
  {
    STATION_ID: 2,
    BIKES_AVAILABLE: 11,
    DOCKS_AVAILABLE: 8,
    RECORDED_AT: "2013-08-29 08:00:00",
  },
  {
    STATION_ID: 70,
    BIKES_AVAILABLE: 14,
    DOCKS_AVAILABLE: 9,
    RECORDED_AT: "2013-08-29 08:00:00",
  },
];

export const CATALOG_COLUMNS = ["STATION_ID", "CITY"] as const;

export const CATALOG_ROWS: Array<Record<string, unknown>> = STATION_ROWS.map(
  (row) => ({ STATION_ID: row.STATION_ID, CITY: row.CITY }),
);

export interface MockDataset {
  columns: readonly string[];
  rows: Array<Record<string, unknown>>;
}

export const TABLE_DATASETS: Record<string, MockDataset> = {
  STATION: { columns: STATION_COLUMNS, rows: STATION_ROWS },
  TRIP: { columns: TRIP_COLUMNS, rows: TRIP_ROWS },
  STATUS: { columns: STATUS_COLUMNS, rows: STATUS_ROWS },
  STATION_CATALOG: { columns: CATALOG_COLUMNS, rows: CATALOG_ROWS },
};

/** City -> owning Site, from `docs/data-schema.md`. */
export const CITY_TO_SITE: Record<string, 1 | 2 | 3> = {
  "San Francisco": 1,
  "San Jose": 2,
  "Mountain View": 3,
  "Palo Alto": 3,
  "Redwood City": 3,
};

export const MOCK_SITES: SitesResponse = {
  sites: [
    {
      site_id: 1,
      status: "ok",
      name: "Site 1 · Tài",
      api_url: "http://127.0.0.1:8001",
    },
    {
      site_id: 2,
      status: "ok",
      name: "Site 2 · Sang",
      api_url: "http://127.0.0.1:8002",
    },
    {
      site_id: 3,
      status: "ok",
      name: "Site 3 · Phú",
      api_url: "http://127.0.0.1:8003",
    },
  ],
};

export const MOCK_SCHEMA: SchemaResponse = {
  tables: [
    {
      name: "STATION",
      columns: [
        { name: "station_id", type: "NUMBER" },
        { name: "station_name", type: "VARCHAR2" },
        { name: "latitude", type: "NUMBER(9,6)" },
        { name: "longitude", type: "NUMBER(9,6)" },
        { name: "dock_count", type: "NUMBER(4)" },
        { name: "city", type: "VARCHAR2" },
        { name: "installation_date", type: "DATE" },
      ],
      primary_key: ["station_id"],
      foreign_keys: [],
    },
    {
      name: "TRIP",
      columns: [
        { name: "trip_id", type: "NUMBER" },
        { name: "duration", type: "NUMBER" },
        { name: "start_date", type: "TIMESTAMP" },
        { name: "start_station_id", type: "NUMBER" },
        { name: "start_station_name", type: "VARCHAR2" },
        { name: "end_date", type: "TIMESTAMP" },
        { name: "end_station_id", type: "NUMBER" },
        { name: "end_station_name", type: "VARCHAR2" },
        { name: "bike_id", type: "NUMBER" },
        { name: "subscription_type", type: "VARCHAR2" },
        { name: "zip_code", type: "VARCHAR2" },
      ],
      primary_key: ["trip_id"],
      foreign_keys: [
        {
          columns: ["start_station_id"],
          references_table: "STATION",
          references_columns: ["station_id"],
        },
        {
          columns: ["end_station_id"],
          references_table: "STATION_CATALOG",
          references_columns: ["station_id"],
        },
      ],
    },
    {
      name: "STATUS",
      columns: [
        { name: "station_id", type: "NUMBER" },
        { name: "bikes_available", type: "NUMBER" },
        { name: "docks_available", type: "NUMBER" },
        { name: "recorded_at", type: "TIMESTAMP" },
      ],
      primary_key: ["station_id", "recorded_at"],
      foreign_keys: [
        {
          columns: ["station_id"],
          references_table: "STATION",
          references_columns: ["station_id"],
        },
      ],
    },
    {
      name: "STATION_CATALOG",
      columns: [
        { name: "station_id", type: "NUMBER" },
        { name: "city", type: "VARCHAR2" },
      ],
      primary_key: ["station_id"],
      foreign_keys: [],
    },
  ],
};

export const MOCK_FRAGMENTS: FragmentsResponse = {
  fragments: [
    {
      global_table: "STATION",
      fragment_id: "STATION_1",
      site_id: 1,
      predicate: "city = 'San Francisco'",
      kind: "horizontal",
    },
    {
      global_table: "STATION",
      fragment_id: "STATION_2",
      site_id: 2,
      predicate: "city = 'San Jose'",
      kind: "horizontal",
    },
    {
      global_table: "STATION",
      fragment_id: "STATION_3",
      site_id: 3,
      predicate:
        "city IN ('Mountain View', 'Palo Alto', 'Redwood City')",
      kind: "horizontal",
    },
    ...[1, 2, 3].flatMap((site) => [
      {
        global_table: "TRIP",
        fragment_id: `TRIP_${site}A`,
        site_id: site,
        predicate: `start_station_id IN STATION_${site}.station_id`,
        kind: "derived" as const,
      },
      {
        global_table: "TRIP",
        fragment_id: `TRIP_${site}B`,
        site_id: site,
        predicate: `trip_id = TRIP_${site}A.trip_id`,
        kind: "vertical" as const,
        columns: ["trip_id", "bike_id", "subscription_type", "zip_code"],
      },
    ]),
    ...[1, 2, 3].map((site) => ({
      global_table: "STATUS",
      fragment_id: `STATUS_${site}`,
      site_id: site,
      predicate: `station_id IN STATION_${site}.station_id`,
      kind: "derived" as const,
    })),
    ...[1, 2, 3].map((site) => ({
      global_table: "STATION_CATALOG",
      fragment_id: "STATION_CATALOG",
      site_id: site,
      predicate: `replica at Site ${site}`,
      kind: "replicated" as const,
    })),
  ],
};

export interface TreeBuildOptions {
  /** Predicate shown on the select node, e.g. `city = 'San Jose'`. */
  predicateLabel: string | null;
  /** Sites whose fragment is proven unusable for this predicate. */
  prunedSites: number[];
}

function relationNode(
  siteId: number,
  predicateLabel: string | null,
  pruned: boolean,
  prefix: string,
): TreeNode {
  const fragmentId = `STATION_${siteId}`;
  return {
    id: `${prefix}-relation-${siteId}`,
    operator: "relation",
    label: fragmentId,
    site_id: siteId,
    fragment_id: fragmentId,
    pruned,
    children: [
      {
        id: `${prefix}-select-${siteId}`,
        operator: "select",
        label: predicateLabel ?? "TRUE",
        site_id: siteId,
        children: [],
      },
    ],
  };
}

/** Build the four trees the dashboard must render for a station query. */
export function buildStationTrees(
  options: TreeBuildOptions,
): Pick<
  QueryResponse,
  | "initial_tree"
  | "initial_optimized_tree"
  | "localized_tree"
  | "optimized_tree"
> {
  const { predicateLabel, prunedSites } = options;
  const predicate = predicateLabel ?? "TRUE";

  const initialTree: TreeNode = {
    id: "initial-project",
    operator: "project",
    label: "*",
    site_id: null,
    children: [
      {
        id: "initial-select",
        operator: "select",
        label: predicate,
        site_id: null,
        children: [
          {
            id: "initial-relation",
            operator: "relation",
            label: "STATION",
            site_id: null,
            children: [],
          },
        ],
      },
    ],
  };

  const initialOptimizedTree: TreeNode = {
    id: "initial-opt-project",
    operator: "project",
    label: "*",
    site_id: null,
    children: [
      {
        id: "initial-opt-select",
        operator: "select",
        label: predicate,
        site_id: null,
        children: [
          {
            id: "initial-opt-relation",
            operator: "relation",
            label: "STATION",
            site_id: null,
            children: [],
          },
        ],
      },
    ],
  };

  const localizedTree: TreeNode = {
    id: "localized-union",
    operator: "union_all",
    label: "STATION fragments",
    site_id: null,
    children: [1, 2, 3].map((siteId) =>
      relationNode(siteId, predicateLabel, false, "localized"),
    ),
  };

  const optimizedTree: TreeNode = {
    id: "optimized-union",
    operator: "union_all",
    label:
      prunedSites.length > 0
        ? `STATION fragments (pruned ${prunedSites.length})`
        : "STATION fragments",
    site_id: null,
    children: [1, 2, 3].map((siteId) =>
      relationNode(
        siteId,
        predicateLabel,
        prunedSites.includes(siteId),
        "optimized",
      ),
    ),
  };

  return {
    initial_tree: initialTree,
    initial_optimized_tree: initialOptimizedTree,
    localized_tree: localizedTree,
    optimized_tree: optimizedTree,
  };
}

/** Default no-filter trees, handy for stories/tests. */
export const MOCK_TREES = buildStationTrees({
  predicateLabel: null,
  prunedSites: [],
});

export const MOCK_QUERY: QueryResponse = {
  ...MOCK_TREES,
  execution_plan: {
    baseline: {
      steps: [
        {
          id: "baseline-1",
          title: "Scan every candidate fragment",
          description: "Read STATION_1, STATION_2, STATION_3 in full.",
          action: "scan",
        },
        {
          id: "baseline-2",
          title: "Filter and project at coordinator",
          description: "Apply predicate and column list after transfer.",
          action: "filter",
        },
      ],
    },
    optimized: {
      steps: [
        {
          id: "optimized-1",
          title: "Prune non-matching Sites",
          description: "Skip fragments whose city cannot match the predicate.",
          action: "prune",
        },
        {
          id: "optimized-2",
          title: "Push filter and projection",
          description: "Send predicate + column list to each remaining Site.",
          action: "pushdown",
        },
      ],
    },
  },
  columns: [...STATION_COLUMNS],
  rows: STATION_ROWS,
  row_count: STATION_ROWS.length,
  sites_accessed: [1, 2, 3],
  fragments_accessed: [1, 2, 3].map((siteId) => ({
    site_id: siteId,
    fragment_id: `STATION_${siteId}`,
  })),
  metrics: {
    execution_time_ms: 18.6,
    network_bytes: 1536,
    remote_requests: 2,
  },
};

export const MOCK_EXPLAIN: QueryResponse = {
  ...MOCK_QUERY,
  columns: [...STATION_COLUMNS],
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

export const MOCK_BENCHMARK: QueryResponse = {
  ...MOCK_QUERY,
  benchmark: {
    baseline: {
      execution_time_ms: 96.4,
      network_bytes: 482_213,
      remote_requests: 6,
      row_count: STATION_ROWS.length,
    },
    optimized: {
      execution_time_ms: 18.6,
      network_bytes: 1536,
      remote_requests: 2,
      row_count: STATION_ROWS.length,
    },
    results_equal: true,
  },
};

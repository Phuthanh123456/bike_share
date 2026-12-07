/**
 * Shared types mirroring `docs/api-contract.md`.
 *
 * These types are the contract between the React dashboard (Sang) and the
 * global/local APIs owned by Phu and Tai. Do not change a field without the
 * three-member review described in `project_rules.md`.
 */

export type SiteId = 1 | 2 | 3;

export const SITE_IDS: readonly SiteId[] = [1, 2, 3] as const;

export const SITE_META: Record<
  SiteId,
  { name: string; owner: string; stations: string }
> = {
  1: { name: "Site 1", owner: "Tài", stations: "San Francisco" },
  2: { name: "Site 2", owner: "Sang", stations: "San Jose" },
  3: { name: "Site 3", owner: "Phú", stations: "Mountain View · Palo Alto · Redwood City" },
};

/** A single node of the algebraic/relational query tree. */
export interface TreeNode {
  id: string;
  operator: string;
  label: string;
  children: TreeNode[];
  site_id: number | null;
  /** Present when the planner proved the fragment/site can be pruned. */
  pruned?: boolean;
  fragment_id?: string;
  global_table?: string;
}

export interface ExecutionStep {
  id?: string;
  title?: string;
  description?: string;
  action?: string;
  site_id?: number | null;
  fragment_id?: string;
  sql?: string;
}

export interface ExecutionPlan {
  steps: ExecutionStep[];
}

export interface QueryMetrics {
  execution_time_ms: number | null;
  network_bytes: number | null;
  remote_requests: number | null;
}

export interface BenchmarkMetricSet extends QueryMetrics {
  row_count: number;
}

export interface BenchmarkResult {
  baseline: BenchmarkMetricSet;
  optimized: BenchmarkMetricSet;
  results_equal: boolean;
}

export interface FragmentAccess {
  site_id: number;
  fragment_id: string;
}

export interface QueryResponse {
  initial_tree: TreeNode;
  initial_optimized_tree: TreeNode;
  localized_tree: TreeNode;
  optimized_tree: TreeNode;
  execution_plan: {
    baseline: ExecutionPlan;
    optimized: ExecutionPlan;
  };
  columns: string[];
  rows: Array<Record<string, unknown>>;
  row_count: number;
  sites_accessed: number[];
  fragments_accessed: FragmentAccess[];
  metrics: QueryMetrics;
  benchmark?: BenchmarkResult;
}

/** Standard error envelope: `{"error":{"code","message","details"}}`. */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface SchemaColumn {
  name: string;
  type: string;
}

export interface ForeignKey {
  columns: string[];
  references_table: string;
  references_columns: string[];
}

export interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
  primary_key: string[];
  foreign_keys: ForeignKey[];
}

export interface SchemaResponse {
  tables: SchemaTable[];
}

export interface FragmentInfo {
  global_table: string;
  fragment_id: string;
  site_id: number;
  predicate: string;
  kind?: "horizontal" | "derived" | "vertical" | "replicated";
  columns?: string[];
}

export interface FragmentsResponse {
  fragments: FragmentInfo[];
}

export interface SiteInfo {
  site_id: number;
  status: string;
  name?: string;
  api_url?: string;
}

export interface SitesResponse {
  sites: SiteInfo[];
}

export interface HealthResponse {
  status: string;
  site_id?: number;
}

export interface DbHealthResponse {
  site_id: number;
  status: string;
}

export type QueryAction = "explain" | "query" | "benchmark";

/** Normalized error consumed by the UI (never contains stack traces/secrets). */
export interface AppError {
  code: string;
  message: string;
  status?: number;
  details?: Record<string, unknown>;
}

export type TreeKind =
  | "initial_tree"
  | "initial_optimized_tree"
  | "localized_tree"
  | "optimized_tree";

export const TREE_META: Record<
  TreeKind,
  { title: string; description: string }
> = {
  initial_tree: {
    title: "Initial tree",
    description: "Parse tree as written by the user.",
  },
  initial_optimized_tree: {
    title: "Initial optimized tree",
    description: "Equivalence-preserving algebra optimization.",
  },
  localized_tree: {
    title: "Localized tree",
    description: "Global relations replaced by physical fragments.",
  },
  optimized_tree: {
    title: "Optimized tree",
    description: "Fragment/site pruning and push-down applied.",
  },
};

export const TREE_ORDER: readonly TreeKind[] = [
  "initial_tree",
  "initial_optimized_tree",
  "localized_tree",
  "optimized_tree",
] as const;

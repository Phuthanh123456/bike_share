import type {
  ApiErrorEnvelope,
  AppError,
  DbHealthResponse,
  FragmentsResponse,
  ForeignKey,
  HealthResponse,
  QueryResponse,
  SchemaColumn,
  SchemaResponse,
  SiteId,
  SitesResponse,
} from "./types";

/** Default coordinator URL used when no per-site env var is configured. */
export const DEFAULT_API_URL = "http://localhost:8000";

/** Error raised by the API client. Mirrors the JSON error envelope contract. */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly details?: Record<string, unknown>;

  constructor(input: {
    code: string;
    message: string;
    status?: number;
    details?: Record<string, unknown>;
  }) {
    super(input.message);
    this.name = "ApiRequestError";
    this.code = input.code;
    this.status = input.status;
    this.details = input.details;
  }
}

function readEnv(): Record<string, string | undefined> {
  try {
    return (import.meta.env ?? {}) as unknown as Record<
      string,
      string | undefined
    >;
  } catch {
    return {};
  }
}

/**
 * Each Site runs the same backend, so the dashboard can choose which Site
 * coordinates the query by pointing at that Site's API URL.
 */
export function resolveSiteBaseUrl(
  siteId: SiteId,
  env: Record<string, string | undefined> = readEnv(),
): string {
  const configured = env[`VITE_API_URL_${siteId}`];
  if (typeof configured === "string" && configured.trim() !== "") {
    return configured.trim().replace(/\/+$/, "");
  }
  return DEFAULT_API_URL;
}

export function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (typeof value !== "object" || value === null) return false;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return (
    typeof candidate.code === "string" && typeof candidate.message === "string"
  );
}

export interface ApiClient {
  baseUrl: string;
  getHealth(): Promise<HealthResponse>;
  getDbHealth(): Promise<DbHealthResponse>;
  getSites(): Promise<SitesResponse>;
  getSchema(): Promise<SchemaResponse>;
  getFragments(): Promise<FragmentsResponse>;
  explain(sql: string): Promise<QueryResponse>;
  query(sql: string): Promise<QueryResponse>;
  benchmark(sql: string): Promise<QueryResponse>;
}

export interface CreateApiClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  /** Abort a request after this many ms. `0` disables the timeout. */
  timeoutMs?: number;
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createApiClient(options: CreateApiClientOptions): ApiClient {
  const { baseUrl, fetchImpl = globalThis.fetch } = options;

  async function request<T>(path: string, init: RequestInit): Promise<T> {
    const timeoutMs = options.timeoutMs ?? (init.method === "POST" ? 75_000 : 15_000);
    const url = joinUrl(baseUrl, path);
    const controller = new AbortController();
    const timer =
      timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal: controller.signal });
    } catch {
      if (controller.signal.aborted) {
        throw new ApiRequestError({
          code: "REQUEST_TIMEOUT",
          message: `Request to ${url} timed out after ${timeoutMs} ms`,
        });
      }
      throw new ApiRequestError({
        code: "NETWORK_ERROR",
        message: `Cannot reach ${url}. Check the Site backend and VPN.`,
      });
    } finally {
      if (timer !== null) clearTimeout(timer);
    }

    if (!response.ok) {
      const body = await safeJson(response);
      if (isApiErrorEnvelope(body)) {
        throw new ApiRequestError({
          code: body.error.code,
          message: body.error.message,
          status: response.status,
          details: body.error.details,
        });
      }
      throw new ApiRequestError({
        code: "HTTP_ERROR",
        message: `Request to ${url} failed with HTTP ${response.status}`,
        status: response.status,
      });
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiRequestError({
        code: "INVALID_RESPONSE",
        message: `Response from ${url} is not valid JSON`,
        status: response.status,
      });
    }
  }

  function get<T>(path: string): Promise<T> {
    return request<T>(path, { method: "GET" });
  }

  function post<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  return {
    baseUrl,
    getHealth: () => get<HealthResponse>("/health"),
    getDbHealth: () => get<DbHealthResponse>("/db/health"),
    getSites: () => get<SitesResponse>("/sites"),
    getSchema: async () => normalizeSchemaResponse(await get<unknown>("/schema")),
    getFragments: () => get<FragmentsResponse>("/fragments"),
    explain: (sql) => post<QueryResponse>("/explain", { sql }),
    query: (sql) => post<QueryResponse>("/query", { sql }),
    benchmark: (sql) => post<QueryResponse>("/benchmark", { sql }),
  };
}

/** Row shape used by the backend `/schema` foreign keys. */
interface RawForeignKey {
  column?: unknown;
  table?: unknown;
  references_column?: unknown;
  columns?: unknown;
  references_table?: unknown;
  references_columns?: unknown;
}

function toStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter((item) => item !== "");
  }
  if (typeof value === "string" && value.trim() !== "") {
    return [value.trim()];
  }
  return [];
}

function normalizeForeignKey(raw: unknown): ForeignKey | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as RawForeignKey;
  // `docs/api-contract.md` leaves the item shape open: the backend emits
  // singular keys ({column, table, references_column}) while the mock engine
  // used plural ones. Accept both so one shape never blanks the dashboard.
  const columns = toStringList(source.columns ?? source.column);
  const referencesTable =
    typeof source.references_table === "string"
      ? source.references_table.trim()
      : typeof source.table === "string"
        ? source.table.trim()
        : "";
  const referencesColumns = toStringList(
    source.references_columns ?? source.references_column,
  );
  if (!referencesTable || columns.length === 0) return null;
  return { columns, references_table: referencesTable, references_columns: referencesColumns };
}

/** Coerce `/schema` payloads from either backend variant into `SchemaResponse`. */
export function normalizeSchemaResponse(value: unknown): SchemaResponse {
  const tables = Array.isArray((value as { tables?: unknown })?.tables)
    ? ((value as { tables: unknown[] }).tables as unknown[])
    : [];
  return {
    tables: tables
      .filter((table): table is Record<string, unknown> => typeof table === "object" && table !== null)
      .map((table) => ({
        name: typeof table.name === "string" ? table.name : "",
        columns: Array.isArray(table.columns)
          ? (table.columns as SchemaColumn[]).filter(
              (column) => typeof column === "object" && column !== null,
            )
          : [],
        primary_key: toStringList(table.primary_key),
        foreign_keys: Array.isArray(table.foreign_keys)
          ? table.foreign_keys
              .map(normalizeForeignKey)
              .filter((foreignKey): foreignKey is ForeignKey => foreignKey !== null)
          : [],
      })),
  };
}

/** Convert any thrown value into the normalized shape the UI renders. */
export function toAppError(error: unknown): AppError {
  if (error instanceof ApiRequestError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
      details: error.details,
    };
  }
  if (error instanceof Error) {
    return { code: "UNKNOWN_ERROR", message: error.message || "Unexpected error" };
  }
  return { code: "UNKNOWN_ERROR", message: String(error) };
}

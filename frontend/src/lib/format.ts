const EM_DASH = "—";
const BYTE_UNITS = ["KB", "MB", "GB", "TB", "PB"] as const;

function isMissing(value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || Number.isNaN(value);
}

/** Human readable byte size, e.g. `1.5 KB`. Missing values render as `—`. */
export function formatBytes(value: number | null | undefined): string {
  if (isMissing(value)) return EM_DASH;

  const bytes = Math.max(0, value);
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  let scaled = bytes / 1024;
  let unit = 0;
  while (scaled >= 1024 && unit < BYTE_UNITS.length - 1) {
    scaled /= 1024;
    unit += 1;
  }
  return `${scaled.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

/** Human readable duration, e.g. `42 ms`, `1.50 s`, `1m 30s`. */
export function formatDuration(value: number | null | undefined): string {
  if (isMissing(value)) return EM_DASH;

  const ms = Math.max(0, value);
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;

  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/** Locale grouped integer, e.g. `10,000`. Missing values render as `—`. */
export function formatNumber(value: number | null | undefined): string {
  if (isMissing(value)) return EM_DASH;
  return new Intl.NumberFormat("en-US").format(value);
}

/**
 * Render one Oracle cell value for the result grid.
 * SQL NULL stays visually distinct from the string `"NULL"`.
 */
export function formatCellValue(value: unknown): string {
  if (value === null) return "NULL";
  if (value === undefined) return "";

  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();

  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return String(value);
}

/** True only for an actual SQL NULL, which the grid renders in italic. */
export function isNullishCell(value: unknown): boolean {
  return value === null;
}

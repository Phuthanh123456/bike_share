#!/usr/bin/env node
/**
 * Real-API benchmark runner (Phase 4/5).
 * Usage: node tests/benchmark/run.mjs [baseUrl]
 * Example: node tests/benchmark/run.mjs http://127.0.0.1:8000
 *
 * Only real backend numbers count; never paste mock values into the report.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const baseUrl = (
  process.argv[2] ??
  process.env.BIKE_API_URL ??
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const { queries } = JSON.parse(
  await readFile(join(here, "queries.json"), "utf8"),
);

function ms(value) {
  return value === null ? "—" : `${Number(value).toFixed(1)} ms`;
}
function bytes(value) {
  if (value === null) return "—";
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 ** 2).toFixed(1)} MB`;
}

console.log(`Benchmark against ${baseUrl} (${queries.length} queries)\n`);

let failures = 0;
for (const query of queries) {
  try {
    const response = await fetch(`${baseUrl}/benchmark`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sql: query.sql }),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${JSON.stringify(body)}`);
    }
    const benchmark = body?.benchmark;
    if (!benchmark) throw new Error("response is missing benchmark block");
    if (!benchmark.results_equal) {
      throw new Error("baseline and optimized returned different result sets");
    }

    console.log(`PASS  ${query.id} — ${query.label}`);
    console.log(
      `      time   baseline ${ms(benchmark.baseline.execution_time_ms)} -> optimized ${ms(benchmark.optimized.execution_time_ms)}`,
    );
    console.log(
      `      bytes  baseline ${bytes(benchmark.baseline.network_bytes)} -> optimized ${bytes(benchmark.optimized.network_bytes)}`,
    );
    console.log(
      `      remote baseline ${benchmark.baseline.remote_requests} -> optimized ${benchmark.optimized.remote_requests}`,
    );
    console.log(`      rows   ${benchmark.optimized.row_count}\n`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL  ${query.id}: ${error.message}\n`);
  }
}

console.log(
  failures === 0
    ? `${queries.length} benchmarks passed`
    : `${failures} benchmark(s) failed`,
);
process.exit(failures === 0 ? 0 : 1);

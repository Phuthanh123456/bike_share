#!/usr/bin/env node
/**
 * Real-API integration runner (Phase 4).
 * Usage: node tests/integration/run.mjs [baseUrl]
 * Example: node tests/integration/run.mjs http://127.0.0.1:8000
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

const { cases } = JSON.parse(
  await readFile(join(here, "test-cases.json"), "utf8"),
);

function fail(message) {
  throw new Error(message);
}

function assertCase(testCase, response, body) {
  const expectation = testCase.expect;

  if (expectation.status === "error") {
    if (response.ok) fail("expected an error response, got HTTP 2xx");
    const code = body?.error?.code;
    if (code !== expectation.code) {
      fail(`expected error.code=${expectation.code}, got ${code}`);
    }
    if (
      expectation.httpStatus !== undefined &&
      response.status !== expectation.httpStatus
    ) {
      fail(`expected HTTP ${expectation.httpStatus}, got ${response.status}`);
    }
    return;
  }

  if (!response.ok) {
    fail(`expected HTTP 2xx, got ${response.status}: ${JSON.stringify(body)}`);
  }
  if (!Array.isArray(body?.columns) || !Array.isArray(body?.rows)) {
    fail("response is missing columns/rows arrays");
  }
  if (body.row_count !== body.rows.length) {
    fail(`row_count ${body.row_count} != rows.length ${body.rows.length}`);
  }
  for (const key of [
    "initial_tree",
    "initial_optimized_tree",
    "localized_tree",
    "optimized_tree",
  ]) {
    if (!body[key] || !Array.isArray(body[key].children)) {
      fail(`response is missing tree ${key}`);
    }
  }

  if (expectation.columns) {
    const actual = JSON.stringify(body.columns);
    const expected = JSON.stringify(expectation.columns);
    if (actual !== expected) fail(`columns ${actual} != ${expected}`);
  }
  if (expectation.minRows !== undefined && body.row_count < expectation.minRows) {
    fail(`row_count ${body.row_count} < ${expectation.minRows}`);
  }
  if (expectation.sites) {
    const actual = [...(body.sites_accessed ?? [])].sort().join(",");
    const expected = [...expectation.sites].sort().join(",");
    if (actual !== expected) fail(`sites_accessed [${actual}] != [${expected}]`);
  }
  for (const row of body.rows ?? []) {
    for (const [column, value] of Object.entries(expectation.rowsMatch ?? {})) {
      if (row[column] !== value) {
        fail(`row.${column}="${row[column]}" != "${value}"`);
      }
    }
    for (const [column, value] of Object.entries(
      expectation.rowsNotMatch ?? {},
    )) {
      if (row[column] === value) {
        fail(`row.${column} must not equal "${value}"`);
      }
    }
  }
}

console.log(`Integration cases against ${baseUrl} (${cases.length} cases)\n`);

let failures = 0;
for (const testCase of cases) {
  try {
    const response = await fetch(`${baseUrl}/query`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sql: testCase.sql }),
    });
    const body = await response.json().catch(() => null);
    assertCase(testCase, response, body);
    console.log(`PASS  ${testCase.id}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL  ${testCase.id}: ${error.message}`);
  }
}

console.log(`\n${cases.length - failures}/${cases.length} passed`);
process.exit(failures === 0 ? 0 : 1);

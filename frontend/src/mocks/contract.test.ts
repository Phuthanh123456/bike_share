import { describe, expect, it } from "vitest";
import integrationCases from "../../../tests/integration/test-cases.json";
import benchmarkSet from "../../../tests/benchmark/queries.json";
import { ApiRequestError } from "@/lib/api";
import { createMockApiClient } from "@/lib/mock-api";
import type { QueryResponse } from "@/lib/types";

interface OkExpectation {
  status: "ok";
  columns?: string[];
  minRows?: number;
  sites?: number[];
  rowsMatch?: Record<string, unknown>;
  rowsNotMatch?: Record<string, unknown>;
}

interface ErrorExpectation {
  status: "error";
  code: string;
  httpStatus?: number;
}

type Expectation = OkExpectation | ErrorExpectation;

interface IntegrationCase {
  id: string;
  sql: string;
  expect: Expectation;
}

const client = createMockApiClient({ latencyMs: 0 });

function assertOkShape(response: QueryResponse) {
  expect(Array.isArray(response.columns)).toBe(true);
  expect(Array.isArray(response.rows)).toBe(true);
  expect(response.row_count).toBe(response.rows.length);
  for (const key of [
    "initial_tree",
    "initial_optimized_tree",
    "localized_tree",
    "optimized_tree",
  ] as const) {
    expect(response[key]).toBeTruthy();
    expect(Array.isArray(response[key].children)).toBe(true);
  }
  expect(Array.isArray(response.execution_plan.baseline.steps)).toBe(true);
  expect(Array.isArray(response.execution_plan.optimized.steps)).toBe(true);
}

describe("integration contract cases (mock client)", () => {
  const cases = (integrationCases as { cases: IntegrationCase[] }).cases;

  it.each(cases.map((testCase) => [testCase.id, testCase] as const))(
    "%s",
    async (_id, testCase) => {
      const expectation = testCase.expect;

      if (expectation.status === "error") {
        let caught: unknown;
        try {
          await client.query(testCase.sql);
        } catch (error) {
          caught = error;
        }
        expect(caught).toBeInstanceOf(ApiRequestError);
        const apiError = caught as ApiRequestError;
        expect(apiError.code).toBe(expectation.code);
        if (expectation.httpStatus !== undefined) {
          expect(apiError.status).toBe(expectation.httpStatus);
        }
        return;
      }

      const response = await client.query(testCase.sql);
      assertOkShape(response);

      if (expectation.columns) {
        expect(response.columns).toEqual(expectation.columns);
      }
      if (expectation.minRows !== undefined) {
        expect(response.row_count).toBeGreaterThanOrEqual(expectation.minRows);
      }
      if (expectation.sites) {
        expect([...response.sites_accessed].sort()).toEqual(
          [...expectation.sites].sort(),
        );
      }
      for (const row of response.rows) {
        if (expectation.rowsMatch) {
          for (const [column, value] of Object.entries(expectation.rowsMatch)) {
            expect(row[column]).toBe(value);
          }
        }
        if (expectation.rowsNotMatch) {
          for (const [column, value] of Object.entries(
            expectation.rowsNotMatch,
          )) {
            expect(row[column]).not.toBe(value);
          }
        }
      }
    },
  );
});

describe("benchmark set", () => {
  const queries = (
    benchmarkSet as {
      queries: Array<{ id: string; label: string; sql: string }>;
    }
  ).queries;

  it("contains at least one pruning query per Site pattern", () => {
    expect(queries.length).toBeGreaterThanOrEqual(3);
    expect(queries.every((query) => /^\s*select\b/i.test(query.sql))).toBe(true);
  });

  it.each(queries.map((query) => [query.id, query] as const))(
    "%s returns comparable baseline/optimized metrics",
    async (_id, query) => {
      const response = await client.benchmark(query.sql);
      const benchmark = response.benchmark;

      expect(benchmark).toBeDefined();
      if (!benchmark) return;

      expect(benchmark.results_equal).toBe(true);
      expect(benchmark.baseline.row_count).toBe(benchmark.optimized.row_count);
      expect(benchmark.baseline.execution_time_ms).not.toBeNull();
      expect(benchmark.optimized.execution_time_ms).not.toBeNull();
      expect(benchmark.optimized.network_bytes!).toBeLessThanOrEqual(
        benchmark.baseline.network_bytes!,
      );
      expect(benchmark.optimized.remote_requests!).toBeLessThanOrEqual(
        benchmark.baseline.remote_requests!,
      );
      expect(response.row_count).toBe(benchmark.optimized.row_count);
    },
  );
});

import {
  Database,
  Gauge,
  GitBranch,
  Layers,
  ListTree,
  Table2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorAlert } from "@/components/common/ErrorAlert";
import { EmptyState } from "@/components/common/EmptyState";
import { LoadingState } from "@/components/common/LoadingState";
import { AppHeader } from "@/components/layout/AppHeader";
import { SiteStatusBar } from "@/components/layout/SiteStatusBar";
import { FragmentsPanel } from "@/components/metadata/FragmentsPanel";
import { SchemaPanel } from "@/components/metadata/SchemaPanel";
import { ActionBar } from "@/components/query/ActionBar";
import { BenchmarkPanel } from "@/components/query/BenchmarkPanel";
import { ExecutionPlanPanel } from "@/components/query/ExecutionPlanPanel";
import { MetricsPanel } from "@/components/query/MetricsPanel";
import { ResultTable } from "@/components/query/ResultTable";
import { SqlEditor, type SqlEditorSample } from "@/components/query/SqlEditor";
import { QueryTreesPanel } from "@/components/tree/QueryTreesPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMetadata, useSiteStatus } from "@/hooks/useApiData";
import { createApiClient, resolveSiteBaseUrl, toAppError, type ApiClient } from "@/lib/api";
import { createMockApiClient, isMockApiClient } from "@/lib/mock-api";
import type { AppError, QueryAction, QueryResponse, SiteId } from "@/lib/types";

const DEFAULT_SQL = "SELECT station_id, city FROM STATION";

const SAMPLE_QUERIES: SqlEditorSample[] = [
  { label: "All stations", sql: DEFAULT_SQL },
  {
    label: "San Jose stations",
    sql: "SELECT station_id, city FROM STATION WHERE city = 'San Jose'",
  },
  {
    label: "Not San Francisco",
    sql: "SELECT station_id, city FROM STATION WHERE city <> 'San Francisco'",
  },
  {
    label: "Trip A+B (station 22)",
    sql: "SELECT trip_id, start_station_id, bike_id FROM TRIP WHERE start_station_id = 22",
  },
  {
    label: "Station catalog",
    sql: "SELECT station_id, city FROM STATION_CATALOG",
  },
];

function initialSiteFromEnv(): SiteId {
  const raw = Number(import.meta.env.VITE_DEFAULT_SITE);
  return raw === 2 || raw === 3 ? raw : 1;
}

export interface AppProps {
  /** Inject a client for tests/stories. Falls back to env-driven config. */
  api?: ApiClient;
  initialSql?: string;
  initialSiteId?: SiteId;
}

export default function App({ api, initialSql, initialSiteId }: AppProps) {
  const [siteId, setSiteId] = useState<SiteId>(
    initialSiteId ?? initialSiteFromEnv,
  );
  const [sql, setSql] = useState(
    initialSql ?? import.meta.env.VITE_DEFAULT_SQL ?? DEFAULT_SQL,
  );
  const [tab, setTab] = useState("results");
  const [response, setResponse] = useState<QueryResponse | null>(null);
  const [loading, setLoading] = useState<QueryAction | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const client = useMemo<ApiClient>(() => {
    if (api) return api;
    const useMock = import.meta.env.VITE_USE_MOCK !== "false";
    return useMock
      ? createMockApiClient({ siteId, latencyMs: 120 })
      : createApiClient({ baseUrl: resolveSiteBaseUrl(siteId) });
  }, [api, siteId]);

  const isMock = isMockApiClient(client);
  const siteStatus = useSiteStatus(client);
  const metadata = useMetadata(client);

  async function run(action: QueryAction) {
    setLoading(action);
    setError(null);
    try {
      const result =
        action === "explain"
          ? await client.explain(sql)
          : action === "query"
            ? await client.query(sql)
            : await client.benchmark(sql);
      setResponse(result);
      setTab(
        action === "explain"
          ? "trees"
          : action === "benchmark"
            ? "benchmark"
            : "results",
      );
    } catch (cause) {
      setResponse(null);
      setError(toAppError(cause));
    } finally {
      setLoading(null);
    }
  }

  function refresh() {
    siteStatus.refresh();
    metadata.refresh();
  }

  return (
    <div className="min-h-full">
      <AppHeader
        siteId={siteId}
        onSiteChange={setSiteId}
        onRefresh={refresh}
        isMock={isMock}
      />

      <main className="mx-auto max-w-7xl space-y-3 px-4 py-4">
        <section aria-label="Site status">
          <SiteStatusBar
            sites={siteStatus.sites}
            loading={siteStatus.loading}
            error={siteStatus.error}
            activeSiteId={siteId}
          />
        </section>

        <section className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <SqlEditor
            value={sql}
            onChange={setSql}
            onRun={() => void run("query")}
            samples={SAMPLE_QUERIES}
          />
          <div className="flex flex-col gap-1.5 pb-1">
            <ActionBar
              loading={loading}
              onExplain={() => void run("explain")}
              onRun={() => void run("query")}
              onBenchmark={() => void run("benchmark")}
            />
            <p className="text-[11px] text-muted-foreground">
              Coordinator Site {siteId}
              {isMock ? " · mock backend" : ""}
            </p>
          </div>
        </section>

        {error ? (
          <ErrorAlert error={error} onDismiss={() => setError(null)} />
        ) : null}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="results">
              <Table2 aria-hidden />
              Results
            </TabsTrigger>
            <TabsTrigger value="trees">
              <ListTree aria-hidden />
              Trees
            </TabsTrigger>
            <TabsTrigger value="plan">
              <GitBranch aria-hidden />
              Plan
            </TabsTrigger>
            <TabsTrigger value="benchmark">
              <Gauge aria-hidden />
              Benchmark
            </TabsTrigger>
            <TabsTrigger value="schema">
              <Database aria-hidden />
              Schema
            </TabsTrigger>
            <TabsTrigger value="fragments">
              <Layers aria-hidden />
              Fragments
            </TabsTrigger>
          </TabsList>

          <TabsContent value="results">
            {loading === "query" ? (
              <LoadingState label="Running distributed query…" />
            ) : response ? (
              <div className="space-y-3">
                <MetricsPanel
                  metrics={response.metrics}
                  rowCount={response.row_count}
                  sitesAccessed={response.sites_accessed}
                  fragmentsAccessed={response.fragments_accessed}
                />
                <ResultTable
                  columns={response.columns}
                  rows={response.rows}
                />
              </div>
            ) : (
              <EmptyState
                message="Run a query to see rows."
                hint="Ctrl/Cmd + Enter runs the editor."
              />
            )}
          </TabsContent>

          <TabsContent value="trees">
            {loading === "explain" ? (
              <LoadingState label="Planning without executing…" />
            ) : response ? (
              <QueryTreesPanel response={response} />
            ) : (
              <EmptyState
                message="Run Explain to inspect the four planner trees."
                hint="initial → initial optimized → localized → optimized"
              />
            )}
          </TabsContent>

          <TabsContent value="plan">
            {response ? (
              <ExecutionPlanPanel plan={response.execution_plan} />
            ) : (
              <EmptyState message="Run a query to see the execution plan." />
            )}
          </TabsContent>

          <TabsContent value="benchmark">
            {loading === "benchmark" ? (
              <LoadingState label="Measuring baseline and optimized plans…" />
            ) : response?.benchmark ? (
              <BenchmarkPanel benchmark={response.benchmark} />
            ) : (
              <EmptyState
                message="Run Benchmark to compare baseline and optimized."
                hint="Both plans must return the same multiset of rows."
              />
            )}
          </TabsContent>

          <TabsContent value="schema">
            <SchemaPanel
              tables={metadata.schema}
              loading={metadata.loading}
              error={metadata.error}
            />
          </TabsContent>

          <TabsContent value="fragments">
            <FragmentsPanel
              fragments={metadata.fragments}
              loading={metadata.loading}
              error={metadata.error}
            />
          </TabsContent>
        </Tabs>
      </main>

      <footer className="mx-auto max-w-7xl px-4 pb-6 pt-2 text-[11px] text-muted-foreground">
        Feature <code className="font-mono">frontend-testing</code> · Sang · Mock
        metrics are for UI development only; report numbers must come from real
        runs.
      </footer>
    </div>
  );
}

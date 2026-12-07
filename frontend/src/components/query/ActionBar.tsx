import { Gauge, ListTree, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { QueryAction } from "@/lib/types";

export interface ActionBarProps {
  loading: QueryAction | null;
  disabled?: boolean;
  onExplain: () => void;
  onRun: () => void;
  onBenchmark: () => void;
}

export function ActionBar({
  loading,
  disabled = false,
  onExplain,
  onRun,
  onBenchmark,
}: ActionBarProps) {
  const busy = loading !== null || disabled;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        onClick={onExplain}
        disabled={busy}
        aria-label="Explain query"
      >
        {loading === "explain" ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <ListTree aria-hidden />
        )}
        {loading === "explain" ? "Explaining…" : "Explain"}
      </Button>

      <Button
        type="button"
        onClick={onRun}
        disabled={busy}
        aria-label="Run query"
      >
        {loading === "query" ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <Play aria-hidden />
        )}
        {loading === "query" ? "Running…" : "Run query"}
      </Button>

      <Button
        type="button"
        variant="outline"
        onClick={onBenchmark}
        disabled={busy}
        aria-label="Run benchmark"
      >
        {loading === "benchmark" ? (
          <Loader2 className="animate-spin" aria-hidden />
        ) : (
          <Gauge aria-hidden />
        )}
        {loading === "benchmark" ? "Benchmarking…" : "Benchmark"}
      </Button>
    </div>
  );
}

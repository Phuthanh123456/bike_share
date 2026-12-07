import { ArrowRight, CheckCircle2, Gauge, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatBytes, formatDuration, formatNumber } from "@/lib/format";
import type { BenchmarkResult } from "@/lib/types";

export interface BenchmarkPanelProps {
  benchmark: BenchmarkResult;
}

function computeSpeedup(
  baseline: number | null,
  optimized: number | null,
): number | null {
  if (baseline === null || optimized === null || optimized <= 0) return null;
  return baseline / optimized;
}

export function BenchmarkPanel({ benchmark }: BenchmarkPanelProps) {
  const { baseline, optimized, results_equal } = benchmark;
  const speedup = computeSpeedup(
    baseline.execution_time_ms,
    optimized.execution_time_ms,
  );

  const rows: Array<{ metric: string; baseline: string; optimized: string }> = [
    {
      metric: "Execution time",
      baseline: formatDuration(baseline.execution_time_ms),
      optimized: formatDuration(optimized.execution_time_ms),
    },
    {
      metric: "Network bytes",
      baseline: formatBytes(baseline.network_bytes),
      optimized: formatBytes(optimized.network_bytes),
    },
    {
      metric: "Remote requests",
      baseline: formatNumber(baseline.remote_requests),
      optimized: formatNumber(optimized.remote_requests),
    },
    {
      metric: "Rows",
      baseline: formatNumber(baseline.row_count),
      optimized: formatNumber(optimized.row_count),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="size-4 text-primary" aria-hidden />
              Baseline vs optimized
            </CardTitle>
            <CardDescription>
              Both plans run the same SQL and must return the same multiset of
              rows. Bytes are measured between coordinator and peer only.
            </CardDescription>
          </div>
          {results_equal ? (
            <Badge variant="success" className="gap-1">
              <CheckCircle2 className="size-3" aria-hidden />
              Identical result sets
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1">
              <XCircle className="size-3" aria-hidden />
              Result sets differ
            </Badge>
          )}
        </div>
        {speedup !== null ? (
          <p className="pt-1 text-xs text-muted-foreground">
            <span className="text-base font-semibold text-primary">
              {speedup.toFixed(1)}× faster
            </span>{" "}
            with the optimized plan
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        <div className="overflow-hidden rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Metric</TableHead>
                <TableHead>Baseline</TableHead>
                <TableHead>
                  <span className="inline-flex items-center gap-1">
                    <ArrowRight className="size-3" aria-hidden />
                    Optimized
                  </span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.metric}>
                  <TableCell className="font-medium">{row.metric}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.baseline}
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold text-primary">
                    {row.optimized}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

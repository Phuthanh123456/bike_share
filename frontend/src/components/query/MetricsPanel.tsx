import { ArrowLeftRight, Clock, Database, Rows3 } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { formatBytes, formatDuration, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FragmentAccess, QueryMetrics } from "@/lib/types";

export interface MetricsPanelProps {
  metrics: QueryMetrics;
  rowCount: number;
  sitesAccessed: number[];
  fragmentsAccessed: FragmentAccess[];
}

interface StatProps {
  label: string;
  value: string;
  icon: ReactNode;
  accent?: boolean;
}

function Stat({ label, value, icon, accent }: StatProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <span aria-hidden>{icon}</span>
        {label}
      </div>
      <p
        className={cn(
          "mt-1 font-mono text-lg font-semibold",
          accent && "text-primary",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function MetricsPanel({
  metrics,
  rowCount,
  sitesAccessed,
  fragmentsAccessed,
}: MetricsPanelProps) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat
          label="Rows"
          value={formatNumber(rowCount)}
          icon={<Rows3 className="size-3.5" />}
        />
        <Stat
          label="Execution time"
          value={formatDuration(metrics.execution_time_ms)}
          icon={<Clock className="size-3.5" />}
          accent
        />
        <Stat
          label="Network bytes"
          value={formatBytes(metrics.network_bytes)}
          icon={<ArrowLeftRight className="size-3.5" />}
        />
        <Stat
          label="Remote requests"
          value={formatNumber(metrics.remote_requests)}
          icon={<Database className="size-3.5" />}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Sites accessed:</span>
        {sitesAccessed.length === 0 ? (
          <Badge variant="outline">none</Badge>
        ) : (
          sitesAccessed.map((site) => (
            <Badge key={site} variant="info">
              Site {site}
            </Badge>
          ))
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Fragments accessed:</span>
        {fragmentsAccessed.length === 0 ? (
          <Badge variant="outline">none</Badge>
        ) : (
          fragmentsAccessed.map((fragment) => (
            <Badge
              key={`${fragment.site_id}-${fragment.fragment_id}`}
              variant="secondary"
              className="font-mono"
            >
              {fragment.fragment_id}
            </Badge>
          ))
        )}
      </div>
    </div>
  );
}

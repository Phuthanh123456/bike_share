import { Activity, Server } from "lucide-react";
import { ErrorAlert } from "@/components/common/ErrorAlert";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE_META, type AppError, type SiteId, type SiteInfo } from "@/lib/types";

export interface SiteStatusBarProps {
  sites: SiteInfo[];
  loading: boolean;
  error: AppError | null;
  activeSiteId: SiteId;
}

export function SiteStatusBar({
  sites,
  loading,
  error,
  activeSiteId,
}: SiteStatusBarProps) {
  if (error && sites.length === 0) {
    return <ErrorAlert error={error} />;
  }

  if (loading && sites.length === 0) {
    return (
      <div className="grid gap-2 sm:grid-cols-3" aria-busy="true">
        {[1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-[74px] w-full" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {sites.map((site) => {
        const id = site.site_id as SiteId;
        const meta = SITE_META[id];
        const active = id === activeSiteId;
        const healthy = site.status === "ok";

        return (
          <div
            key={site.site_id}
            data-testid={`site-card-${site.site_id}`}
            data-active={active ? "true" : "false"}
            className={
              "rounded-lg border bg-card p-3 transition-colors " +
              (active
                ? "border-primary/60 ring-1 ring-primary/40"
                : "border-border")
            }
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Server className="size-3.5 text-muted-foreground" aria-hidden />
                <span className="text-xs font-semibold">
                  {site.name ?? `Site ${site.site_id}`}
                </span>
              </div>
              <Badge variant={healthy ? "success" : "destructive"}>
                <Activity className="size-3" aria-hidden />
                {site.status}
              </Badge>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {meta ? `${meta.owner} · ${meta.stations}` : `Site ${id}`}
            </p>
            <p className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
              {site.api_url ?? "url not configured"}
            </p>
            {active ? (
              <p className="mt-1 text-[10px] font-medium uppercase tracking-wide text-primary">
                coordinator
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

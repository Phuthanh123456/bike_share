import { Database, RefreshCw, Waypoints } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SITE_IDS, SITE_META, type SiteId } from "@/lib/types";

export interface AppHeaderProps {
  siteId: SiteId;
  onSiteChange: (siteId: SiteId) => void;
  onRefresh: () => void;
  isMock: boolean;
}

export function AppHeader({
  siteId,
  onSiteChange,
  onRefresh,
  isMock,
}: AppHeaderProps) {
  return (
    <header className="border-b border-border bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/60">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Waypoints className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-sm font-semibold leading-tight">
              BikeShare Distributed Query Engine
            </h1>
            <p className="text-[11px] text-muted-foreground">
              P2P · 3 Sites · global <code className="font-mono">SELECT</code>{" "}
              over Oracle fragments
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {isMock ? (
            <Badge variant="warning" title="Mock data is for UI development only">
              Mock data
            </Badge>
          ) : null}

          <label
            htmlFor="coordinator-site"
            className="text-[11px] uppercase tracking-wide text-muted-foreground"
          >
            Coordinator Site
          </label>
          <select
            id="coordinator-site"
            aria-label="Coordinator Site"
            value={siteId}
            onChange={(event) =>
              onSiteChange(Number(event.target.value) as SiteId)
            }
            className="h-8 rounded-md border border-input bg-background px-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SITE_IDS.map((id) => (
              <option key={id} value={id}>
                {SITE_META[id].name} · {SITE_META[id].owner}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            aria-label="Refresh sites and metadata"
          >
            <RefreshCw aria-hidden />
            Refresh
          </Button>

          <span className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
            <Database className="size-3.5" aria-hidden />
            Site {siteId}
          </span>
        </div>
      </div>
    </header>
  );
}

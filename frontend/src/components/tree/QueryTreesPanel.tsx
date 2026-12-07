import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TreeNodeView } from "@/components/tree/TreeNodeView";
import { collectTreeStats } from "@/lib/query-trees";
import { TREE_META, TREE_ORDER, type QueryResponse } from "@/lib/types";

export interface QueryTreesPanelProps {
  response: QueryResponse;
}

/**
 * Renders the four planner stages side by side so the optimization can be
 * inspected: initial -> initial optimized -> localized -> optimized.
 */
export function QueryTreesPanel({ response }: QueryTreesPanelProps) {
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {TREE_ORDER.map((stage) => {
        const tree = response[stage];
        const meta = TREE_META[stage];
        const stats = collectTreeStats(tree);

        return (
          <Card key={stage}>
            <div
              data-tree-stage={stage}
              data-testid={`tree-stage-${stage}`}
              className="flex h-full flex-col"
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{meta.title}</CardTitle>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {meta.description}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 font-mono">
                    {stage}
                  </Badge>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{stats.total} nodes</Badge>
                  {stats.pruned > 0 ? (
                    <Badge variant="muted">{stats.pruned} pruned</Badge>
                  ) : (
                    <Badge variant="outline">no pruning</Badge>
                  )}
                  {stats.sites.map((site) => (
                    <Badge key={site} variant="info">
                      Site {site}
                    </Badge>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="max-h-80 flex-1 overflow-auto scrollbar-thin">
                <TreeNodeView node={tree} defaultExpanded />
              </CardContent>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

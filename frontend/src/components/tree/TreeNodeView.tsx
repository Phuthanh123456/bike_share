import { ChevronRight, CircleSlash } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { isPrunedNode } from "@/lib/query-trees";
import type { TreeNode } from "@/lib/types";

export interface TreeNodeViewProps {
  node: TreeNode;
  defaultExpanded?: boolean;
  depth?: number;
}

function operatorVariant(operator: string) {
  switch (operator.toLowerCase()) {
    case "select":
      return "info" as const;
    case "project":
      return "secondary" as const;
    case "relation":
      return "outline" as const;
    case "join":
      return "warning" as const;
    case "union_all":
    case "union":
      return "default" as const;
    default:
      return "muted" as const;
  }
}

export function TreeNodeView({
  node,
  defaultExpanded = false,
  depth = 0,
}: TreeNodeViewProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const pruned = isPrunedNode(node);
  const children = Array.isArray(node.children) ? node.children : [];
  const hasChildren = children.length > 0;

  const header = (
    <>
      {hasChildren ? (
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-90",
          )}
          aria-hidden
        />
      ) : (
        <span className="ml-4 h-0 w-0" aria-hidden />
      )}
      <Badge variant={pruned ? "muted" : operatorVariant(node.operator)}>
        {node.operator}
      </Badge>
      <span
        className={cn(
          "min-w-0 break-words font-mono text-xs",
          pruned && "line-through decoration-muted-foreground/60",
        )}
      >
        {node.label}
      </span>
    </>
  );

  return (
    <div
      data-testid="tree-node"
      data-pruned={pruned ? "true" : "false"}
      data-depth={depth}
      className={cn(
        "rounded-md py-0.5",
        pruned && "opacity-60",
        depth === 0 && "bg-muted/30 p-1.5",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {header}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-0.5">
            {header}
          </div>
        )}
        {typeof node.site_id === "number" ? (
          <Badge variant="outline">Site {node.site_id}</Badge>
        ) : null}
        {node.fragment_id && node.fragment_id !== node.label ? (
          <Badge variant="secondary" className="font-mono">
            {node.fragment_id}
          </Badge>
        ) : null}
        {pruned ? (
          <Badge variant="muted" className="gap-1">
            <CircleSlash className="size-3" aria-hidden />
            pruned
          </Badge>
        ) : null}
      </div>

      {hasChildren && expanded ? (
        <div className="ml-2 mt-0.5 space-y-0.5 border-l border-border pl-3">
          {children.map((child, index) => (
            <TreeNodeView
              key={child.id ?? `${node.id}-child-${index}`}
              node={child}
              depth={depth + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

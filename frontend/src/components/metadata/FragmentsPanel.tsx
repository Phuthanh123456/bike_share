import { EmptyState } from "@/components/common/EmptyState";
import { ErrorAlert } from "@/components/common/ErrorAlert";
import { LoadingState } from "@/components/common/LoadingState";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AppError, FragmentInfo } from "@/lib/types";

export interface FragmentsPanelProps {
  fragments: FragmentInfo[];
  loading: boolean;
  error: AppError | null;
}

function kindVariant(kind: FragmentInfo["kind"]) {
  switch (kind) {
    case "horizontal":
      return "info" as const;
    case "derived":
      return "default" as const;
    case "vertical":
      return "warning" as const;
    case "replicated":
      return "success" as const;
    default:
      return "outline" as const;
  }
}

export function FragmentsPanel({
  fragments,
  loading,
  error,
}: FragmentsPanelProps) {
  if (loading) return <LoadingState label="Loading fragmentation metadata…" />;
  if (error) return <ErrorAlert error={error} />;
  if (fragments.length === 0) {
    return <EmptyState message="No fragmentation metadata returned." />;
  }

  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {fragments.length} physical fragment entries across three Sites.
        STATION_CATALOG is replicated; TRIP is rebuilt from A JOIN B per Site.
      </p>
      <div className="max-h-[28rem] overflow-auto rounded-lg border border-border scrollbar-thin">
        <Table>
          <TableHeader className="sticky top-0 z-10">
            <TableRow>
              <TableHead>Global table</TableHead>
              <TableHead>Fragment</TableHead>
              <TableHead>Site</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Predicate / rule</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fragments.map((fragment, index) => (
              <TableRow key={`${fragment.fragment_id}-${fragment.site_id}-${index}`}>
                <TableCell className="font-mono text-xs">
                  {fragment.global_table}
                </TableCell>
                <TableCell className="font-mono text-xs font-semibold">
                  {fragment.fragment_id}
                </TableCell>
                <TableCell>
                  <Badge variant="outline">Site {fragment.site_id}</Badge>
                </TableCell>
                <TableCell>
                  {fragment.kind ? (
                    <Badge variant={kindVariant(fragment.kind)}>
                      {fragment.kind}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal font-mono text-[11px] text-muted-foreground">
                  {fragment.predicate}
                  {fragment.columns ? (
                    <span className="block text-[10px]">
                      columns: {fragment.columns.join(", ")}
                    </span>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

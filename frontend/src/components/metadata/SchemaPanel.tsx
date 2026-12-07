import { KeyRound, Link2 } from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorAlert } from "@/components/common/ErrorAlert";
import { LoadingState } from "@/components/common/LoadingState";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AppError, SchemaTable } from "@/lib/types";

export interface SchemaPanelProps {
  tables: SchemaTable[];
  loading: boolean;
  error: AppError | null;
}

export function SchemaPanel({ tables, loading, error }: SchemaPanelProps) {
  if (loading) return <LoadingState label="Loading global schema…" />;
  if (error) return <ErrorAlert error={error} />;
  if (tables.length === 0) {
    return <EmptyState message="No schema metadata returned." />;
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {tables.map((table) => (
        <Card key={table.name}>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-mono">{table.name}</CardTitle>
              <Badge variant="outline">{table.columns.length} columns</Badge>
            </div>
            <div className="flex flex-wrap gap-1">
              <Badge variant="info" className="gap-1">
                <KeyRound className="size-3" aria-hidden />
                PK: {table.primary_key.join(", ")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <ul className="divide-y divide-border rounded-md border border-border">
              {table.columns.map((column) => (
                <li
                  key={column.name}
                  className="flex items-center justify-between gap-2 px-2 py-1"
                >
                  <span className="font-mono text-xs">{column.name}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {column.type}
                  </span>
                </li>
              ))}
            </ul>
            {table.foreign_keys.length > 0 ? (
              <ul className="space-y-1">
                {table.foreign_keys.map((foreignKey) => (
                  <li
                    key={`${foreignKey.columns.join(",")}-${foreignKey.references_table}`}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                  >
                    <Link2 className="size-3" aria-hidden />
                    <span className="font-mono">
                      {foreignKey.columns.join(", ")} →{" "}
                      {foreignKey.references_table}.
                      {foreignKey.references_columns.join(", ")}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

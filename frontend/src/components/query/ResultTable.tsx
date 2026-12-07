import { formatCellValue, isNullishCell } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/common/EmptyState";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface ResultTableProps {
  columns: string[];
  rows: Array<Record<string, unknown>>;
  /** Cap the rendered rows so a 10k-row response stays responsive. */
  maxRows?: number;
  emptyMessage?: string;
}

export function ResultTable({
  columns,
  rows,
  maxRows = 100,
  emptyMessage = "No rows returned.",
}: ResultTableProps) {
  if (rows.length === 0 || columns.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  const visibleRows = rows.slice(0, maxRows);

  return (
    <div className="space-y-2">
      <div className="max-h-[28rem] overflow-auto rounded-lg border border-border scrollbar-thin">
        <Table>
          <TableHeader className="sticky top-0 z-10">
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{column}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {columns.map((column) => (
                  <TableCell key={column} className="font-mono text-xs">
                    <CellValue value={row[column]} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-right text-xs text-muted-foreground">
        {rows.length > visibleRows.length
          ? `Showing ${visibleRows.length} of ${rows.length} rows`
          : `${rows.length} row${rows.length === 1 ? "" : "s"}`}
      </p>
    </div>
  );
}

function CellValue({ value }: { value: unknown }) {
  if (isNullishCell(value)) {
    return <span className="italic text-muted-foreground">NULL</span>;
  }
  return (
    <span className={cn(typeof value === "string" && "whitespace-pre-wrap")}>
      {formatCellValue(value)}
    </span>
  );
}

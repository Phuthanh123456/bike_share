import { Keyboard, Sparkles, TerminalSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface SqlEditorSample {
  label: string;
  sql: string;
}

export interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  samples: ReadonlyArray<SqlEditorSample>;
}

export function SqlEditor({ value, onChange, onRun, samples }: SqlEditorProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TerminalSquare className="size-4 text-primary" aria-hidden />
              SQL editor
            </CardTitle>
            <CardDescription>
              One SELECT over a global table: STATION, TRIP, STATUS or
              STATION_CATALOG. Physical fragments are never queried directly.
            </CardDescription>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Keyboard className="size-3.5" aria-hidden />
            Ctrl/Cmd + Enter to run
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <Label htmlFor="sql-editor" className="sr-only">
          SQL query
        </Label>
        <Textarea
          id="sql-editor"
          aria-label="SQL query"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              onRun();
            }
          }}
          spellCheck={false}
          rows={5}
          className="min-h-28 resize-y font-mono text-xs leading-relaxed"
          placeholder="SELECT city FROM STATION WHERE city = 'San Jose'"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wide text-muted-foreground">
            <Sparkles className="size-3.5" aria-hidden />
            Samples
          </span>
          {samples.map((sample) => (
            <Button
              key={sample.label}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange(sample.sql)}
            >
              {sample.label}
            </Button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-muted-foreground">
            {value.length} chars
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

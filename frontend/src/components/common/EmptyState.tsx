import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  message: string;
  hint?: string;
  icon?: ReactNode;
  className?: string;
}

/** Neutral placeholder used for empty result sets and unloaded panels. */
export function EmptyState({ message, hint, icon, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center",
        className,
      )}
    >
      <span className="text-muted-foreground">
        {icon ?? <Inbox className="size-6" aria-hidden />}
      </span>
      <p className="text-sm text-muted-foreground">{message}</p>
      {hint ? <p className="text-xs text-muted-foreground/80">{hint}</p> : null}
    </div>
  );
}

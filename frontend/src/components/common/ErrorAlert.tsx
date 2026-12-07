import { AlertTriangle, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AppError } from "@/lib/types";

export interface ErrorAlertProps {
  error: AppError;
  onDismiss?: () => void;
}

/** Renders the normalized API error without leaking stack traces or secrets. */
export function ErrorAlert({ error, onDismiss }: ErrorAlertProps) {
  return (
    <Alert variant="destructive" data-testid="error-alert">
      <AlertTriangle aria-hidden />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <AlertTitle className="flex flex-wrap items-center gap-2">
            <span>{error.message}</span>
            <Badge variant="destructive" className="font-mono">
              {error.code}
            </Badge>
            {error.status ? (
              <Badge variant="outline">HTTP {error.status}</Badge>
            ) : null}
          </AlertTitle>
          <AlertDescription>
            Fix the request and try again. A distributed query never returns a
            partial result when a required Site fails.
          </AlertDescription>
        </div>
        {onDismiss ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            <X />
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}

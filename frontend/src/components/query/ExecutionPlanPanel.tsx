import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ExecutionPlan } from "@/lib/types";

export interface ExecutionPlanPanelProps {
  plan: {
    baseline: ExecutionPlan;
    optimized: ExecutionPlan;
  };
}

function PlanCard({
  title,
  description,
  plan,
  accent,
}: {
  title: string;
  description: string;
  plan: ExecutionPlan;
  accent?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {plan.steps.length === 0 ? (
            <li className="text-xs text-muted-foreground">No steps planned.</li>
          ) : (
            plan.steps.map((step, index) => (
              <li
                key={step.id ?? `${title}-${index}`}
                className="rounded-md border border-border p-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={accent ? "info" : "secondary"}>
                    {index + 1}
                  </Badge>
                  <span className="text-xs font-medium">
                    {step.title ?? step.action ?? "step"}
                  </span>
                  {step.site_id !== undefined && step.site_id !== null ? (
                    <Badge variant="outline">Site {step.site_id}</Badge>
                  ) : null}
                  {step.fragment_id ? (
                    <Badge variant="secondary" className="font-mono">
                      {step.fragment_id}
                    </Badge>
                  ) : null}
                </div>
                {step.description ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {step.description}
                  </p>
                ) : null}
                {step.sql ? (
                  <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 font-mono text-[10px]">
                    {step.sql}
                  </pre>
                ) : null}
              </li>
            ))
          )}
        </ol>
      </CardContent>
    </Card>
  );
}

export function ExecutionPlanPanel({ plan }: ExecutionPlanPanelProps) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <PlanCard
        title="Baseline plan"
        description="Read every candidate fragment, then filter at the coordinator."
        plan={plan.baseline}
      />
      <PlanCard
        title="Optimized plan"
        description="Prune proven fragments and push filter/projection to each Site."
        plan={plan.optimized}
        accent
      />
      <p className="col-span-full inline-flex items-center gap-1 text-xs text-muted-foreground">
        <ArrowRight className="size-3.5" aria-hidden />
        The optimized plan must return the same multiset of rows as the
        baseline.
      </p>
    </div>
  );
}

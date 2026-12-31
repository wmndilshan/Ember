"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  CheckCircle2Icon,
  type ClockIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExecutionStatus } from "@/generated/prisma";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";

const STATUS_META: Record<
  ExecutionStatus,
  { label: string; className: string; icon: typeof ClockIcon; spin?: boolean }
> = {
  SUCCESS: {
    label: "Succeeded",
    className:
      "border-transparent bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    icon: CheckCircle2Icon,
  },
  FAILED: {
    label: "Failed",
    className: "border-transparent bg-destructive/15 text-destructive",
    icon: XCircleIcon,
  },
  RUNNING: {
    label: "Running",
    className:
      "border-transparent bg-blue-500/15 text-blue-600 dark:text-blue-400",
    icon: Loader2Icon,
    spin: true,
  },
};

const duration = (start: Date, end: Date | null) => {
  if (!end) return null;
  const seconds = (new Date(end).getTime() - new Date(start).getTime()) / 1000;
  if (seconds < 1) return `${Math.round(seconds * 1000)}ms`;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${Math.round(seconds % 60)}s`;
};

/** Past runs of one workflow, shown in the editor's Executions tab. */
export const WorkflowExecutionsPanel = ({
  workflowId,
}: {
  workflowId: string;
}) => {
  const trpc = useTRPC();
  const { data, isLoading } = useQuery(
    trpc.executions.getMany.queryOptions(
      { workflowId, pageSize: 30 },
      {
        refetchInterval: (query) =>
          query.state.data?.items.some((e) => e.status === "RUNNING")
            ? 1500
            : false,
      },
    ),
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Executions</h2>
        {data && (
          <span className="text-xs text-muted-foreground">
            {data.items.length}
            {data.items.length === 1 ? " run" : " runs"}
          </span>
        )}
      </div>

      {isLoading && (
        <div className="space-y-2">
          {["a", "b", "c", "d"].map((key) => (
            <Skeleton key={key} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No runs yet. Use “Test workflow” to run it.
        </p>
      )}

      {data?.items.map((execution) => {
        const meta = STATUS_META[execution.status] ?? STATUS_META.RUNNING;
        const Icon = meta.icon;
        const took = duration(execution.startedAt, execution.completedAt);
        return (
          <Link
            key={execution.id}
            href={`/executions/${execution.id}`}
            className="group flex items-center gap-3 rounded-lg border bg-card p-3 text-sm transition-colors hover:bg-accent"
          >
            <Icon
              className={cn(
                "size-4 shrink-0",
                meta.spin && "animate-spin",
                execution.status === "SUCCESS" && "text-emerald-600",
                execution.status === "FAILED" && "text-destructive",
                execution.status === "RUNNING" && "text-blue-600",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn("gap-1", meta.className)}
                >
                  {meta.label}
                </Badge>
                <span className="text-muted-foreground">{execution.mode}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {formatDistanceToNow(execution.startedAt, { addSuffix: true })}
              </p>
            </div>
            {took && (
              <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                {took}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
};

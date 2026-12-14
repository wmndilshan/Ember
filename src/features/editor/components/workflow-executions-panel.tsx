"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  CheckCircle2Icon,
  ClockIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import type { ExecutionStatus } from "@/generated/prisma";
import { useTRPC } from "@/trpc/client";

const StatusIcon = ({ status }: { status: ExecutionStatus }) => {
  if (status === "SUCCESS")
    return <CheckCircle2Icon className="size-4 text-green-600" />;
  if (status === "FAILED")
    return <XCircleIcon className="size-4 text-red-600" />;
  if (status === "RUNNING")
    return <Loader2Icon className="size-4 animate-spin text-blue-600" />;
  return <ClockIcon className="size-4 text-muted-foreground" />;
};

const duration = (start: Date, end: Date | null) =>
  end
    ? `${((new Date(end).getTime() - new Date(start).getTime()) / 1000).toFixed(1)}s`
    : "…";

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
    <div className="mx-auto w-full max-w-3xl space-y-2 p-6">
      <h2 className="text-lg font-semibold">Executions</h2>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {data && data.items.length === 0 && (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No runs yet. Use “Test workflow” to run it.
        </p>
      )}
      {data?.items.map((execution) => (
        <Link
          key={execution.id}
          href={`/executions/${execution.id}`}
          className="flex items-center gap-3 rounded-lg border bg-card p-3 text-sm hover:bg-accent"
        >
          <StatusIcon status={execution.status} />
          <span className="font-medium capitalize">
            {execution.status.toLowerCase()}
          </span>
          <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
            {execution.mode}
          </span>
          <span className="ml-auto text-muted-foreground">
            {formatDistanceToNow(execution.startedAt, { addSuffix: true })} ·{" "}
            {duration(execution.startedAt, execution.completedAt)}
          </span>
        </Link>
      ))}
    </div>
  );
};

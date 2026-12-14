"use client";

import { formatDistanceToNow } from "date-fns";
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  ClockIcon,
  Loader2Icon,
  MinusCircleIcon,
  RotateCcwIcon,
  SquareIcon,
  TrashIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { JsonTree } from "@/features/nodes/components/json-tree";
import { type ExecutionStatus, StepStatus } from "@/generated/prisma";
import { cn } from "@/lib/utils";
import {
  useCancelExecution,
  useRemoveExecution,
  useRerunExecution,
  useSuspenseExecution,
} from "../hooks/use-executions";

const StatusIcon = ({ status }: { status: ExecutionStatus | StepStatus }) => {
  switch (status) {
    case "SUCCESS":
      return <CheckCircle2Icon className="size-5 text-green-600" />;
    case "FAILED":
      return <XCircleIcon className="size-5 text-red-600" />;
    case "RUNNING":
      return <Loader2Icon className="size-5 animate-spin text-blue-600" />;
    case StepStatus.SKIPPED:
      return <MinusCircleIcon className="size-5 text-muted-foreground" />;
    default:
      return <ClockIcon className="size-5 text-muted-foreground" />;
  }
};

const label = (status: string) =>
  status.charAt(0) + status.slice(1).toLowerCase();

const seconds = (start: Date, end: Date | null) =>
  end
    ? `${((new Date(end).getTime() - new Date(start).getTime()) / 1000).toFixed(2)}s`
    : "…";

const Fact = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div>
    <p className="text-sm font-medium text-muted-foreground">{title}</p>
    <div className="text-sm">{children}</div>
  </div>
);

export const ExecutionView = ({ executionId }: { executionId: string }) => {
  const router = useRouter();
  const { data: execution } = useSuspenseExecution(executionId);
  const remove = useRemoveExecution();
  const cancel = useCancelExecution();
  const rerun = useRerunExecution();
  const [showStack, setShowStack] = useState(false);

  return (
    <div className="space-y-4">
      <Card className="shadow-none">
        <CardHeader>
          <div className="flex items-center gap-3">
            <StatusIcon status={execution.status} />
            <div className="flex-1">
              <CardTitle>{label(execution.status)}</CardTitle>
              <CardDescription>
                Execution of {execution.workflow.name}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {execution.status === "RUNNING" ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={cancel.isPending}
                  onClick={() => cancel.mutate({ id: execution.id })}
                >
                  <SquareIcon className="size-4 fill-current" /> Cancel
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={rerun.isPending}
                  onClick={() =>
                    rerun.mutate(
                      { id: execution.id },
                      {
                        onSuccess: (data) => {
                          router.push(`/executions/${data.id}`);
                        },
                      },
                    )
                  }
                >
                  <RotateCcwIcon className="size-4" /> Re-run
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                disabled={remove.isPending || execution.status === "RUNNING"}
                onClick={() =>
                  remove.mutate(
                    { id: execution.id },
                    { onSuccess: () => router.push("/executions") },
                  )
                }
              >
                <TrashIcon className="size-4" /> Delete
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Fact title="Workflow">
              <Link
                prefetch
                className="text-primary hover:underline"
                href={`/workflows/${execution.workflowId}`}
              >
                {execution.workflow.name}
              </Link>
            </Fact>
            <Fact title="Started">
              {formatDistanceToNow(execution.startedAt, { addSuffix: true })}
            </Fact>
            <Fact title="Duration">
              {seconds(execution.startedAt, execution.completedAt)}
            </Fact>
            <Fact title="Trigger">
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                {execution.mode}
              </span>
            </Fact>
          </div>

          {execution.error && (
            <div className="space-y-3 rounded-md bg-destructive/10 p-4">
              <div>
                <p className="mb-2 text-sm font-medium text-destructive">
                  Error
                </p>
                <p className="font-mono text-sm text-destructive">
                  {execution.error}
                </p>
              </div>
              {execution.errorStack && (
                <Collapsible open={showStack} onOpenChange={setShowStack}>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                    >
                      {showStack ? "Hide stack trace" : "Show stack trace"}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <pre className="mt-2 overflow-auto rounded bg-destructive/10 p-2 font-mono text-xs text-destructive">
                      {execution.errorStack}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Steps</CardTitle>
          <CardDescription>
            What each node did, in order. Open a step to see its output.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {execution.steps.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No steps were recorded.
            </p>
          )}
          {execution.steps.map((step) => (
            <StepRow key={step.id} step={step} />
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

type Step = ReturnType<typeof useSuspenseExecution>["data"]["steps"][number];

const StepRow = ({ step }: { step: Step }) => {
  const [open, setOpen] = useState(step.status === "FAILED");
  const output = step.output as
    | Record<string, unknown>
    | unknown[]
    | string
    | number
    | boolean
    | null;
  const hasOutput = output !== null && output !== undefined;

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="rounded-lg border"
    >
      <CollapsibleTrigger className="flex w-full items-center gap-3 p-3 text-left text-sm">
        <StatusIcon status={step.status} />
        <span
          className={cn(
            "font-medium",
            step.status === "SKIPPED" && "text-muted-foreground",
          )}
        >
          {step.nodeName}
        </span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
          {step.nodeType}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          {step.status === "SKIPPED"
            ? "skipped"
            : seconds(step.startedAt, step.finishedAt)}
        </span>
        <ChevronRightIcon
          className={cn("size-4 transition-transform", open && "rotate-90")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t p-3">
        {step.error && (
          <p className="mb-2 rounded bg-destructive/10 p-2 font-mono text-xs text-destructive">
            {step.error}
          </p>
        )}
        {hasOutput && typeof output === "object" ? (
          <JsonTree
            data={
              Array.isArray(output)
                ? { items: output }
                : (output as Record<string, unknown>)
            }
          />
        ) : hasOutput ? (
          <pre className="rounded bg-muted p-2 text-xs">{String(output)}</pre>
        ) : (
          !step.error && (
            <p className="text-sm text-muted-foreground">No output.</p>
          )
        )}
      </CollapsibleContent>
    </Collapsible>
  );
};

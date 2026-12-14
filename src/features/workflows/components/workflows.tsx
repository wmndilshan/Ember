"use client";

import { formatDistanceToNow } from "date-fns";
import {
  ArrowUpRightIcon,
  BotIcon,
  Clock3Icon,
  GitBranchIcon,
  PlayIcon,
  PlusIcon,
  TriangleAlertIcon,
  WorkflowIcon,
  ZapIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  EmptyView,
  EntityContainer,
  EntityHeader,
  EntityItem,
  EntityList,
  EntityPagination,
  EntitySearch,
  ErrorView,
  LoadingView,
} from "@/components/entity-components";
import type { Workflow } from "@/generated/prisma";
import { useEntitySearch } from "@/hooks/use-entity-search";
import {
  useCreateWorkflow,
  useDuplicateWorkflow,
  useRemoveWorkflow,
  useSuspenseWorkflows,
} from "../hooks/use-workflows";
import { useWorkflowsParams } from "../hooks/use-workflows-params";

export const WorkflowsSearch = () => {
  const [params, setParams] = useWorkflowsParams();
  const { searchValue, onSearchChange } = useEntitySearch({
    params,
    setParams,
  });

  return (
    <EntitySearch
      value={searchValue}
      onChange={onSearchChange}
      placeholder="Search workflows"
    />
  );
};

export const WorkflowsList = () => {
  const workflows = useSuspenseWorkflows();

  return (
    <>
      <WorkflowStats workflows={workflows.data.items} />
      <QuickStart />
      <EntityList
        items={workflows.data.items}
        getKey={(workflow) => workflow.id}
        renderItem={(workflow) => <WorkflowItem data={workflow} />}
        emptyView={<WorkflowsEmpty />}
        className="gap-y-3"
      />
    </>
  );
};

type WorkflowSummary = WorkflowRow;

const WorkflowStats = ({ workflows }: { workflows: WorkflowSummary[] }) => {
  const active = workflows.filter((workflow) => workflow.active).length;
  const needsAttention = workflows.filter(
    (workflow) => workflow.executions?.[0]?.status === "FAILED",
  ).length;
  const nodes = workflows.reduce(
    (total, workflow) => total + (workflow._count?.nodes ?? 0),
    0,
  );

  const stats = [
    {
      label: "Active automations",
      value: active,
      icon: ZapIcon,
      tone: "text-emerald-500 bg-emerald-500/10",
    },
    {
      label: "Needs attention",
      value: needsAttention,
      icon: TriangleAlertIcon,
      tone: needsAttention
        ? "text-amber-500 bg-amber-500/10"
        : "text-muted-foreground bg-muted",
    },
    {
      label: "Steps in workspace",
      value: nodes,
      icon: GitBranchIcon,
      tone: "text-sky-500 bg-sky-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {stats.map(({ label, value, icon: Icon, tone }) => (
        <div key={label} className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              {label}
            </span>
            <span
              className={`flex size-8 items-center justify-center rounded-lg ${tone}`}
            >
              <Icon className="size-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
        </div>
      ))}
    </div>
  );
};

const QuickStart = () => {
  const router = useRouter();
  const createWorkflow = useCreateWorkflow();

  const createFromPrompt = (prompt: string) => {
    createWorkflow.mutate(undefined, {
      onSuccess: (data) =>
        router.push(
          `/workflows/${data.id}?prompt=${encodeURIComponent(prompt)}`,
        ),
    });
  };

  const starters = [
    {
      title: "Start from scratch",
      detail: "Compose a workflow visually",
      icon: PlusIcon,
      prompt: "Help me build a workflow",
    },
    {
      title: "AI workflow builder",
      detail: "Describe an automation in plain English",
      icon: BotIcon,
      prompt: "I want to build an automation",
    },
    {
      title: "Connect a trigger",
      detail: "Listen for events and take action",
      icon: PlayIcon,
      prompt: "Help me set up a trigger",
    },
  ];

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-sm font-semibold">Create faster</h2>
          <p className="text-xs text-muted-foreground">
            Choose a starting point for your next automation.
          </p>
        </div>
        <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
          <Clock3Icon className="size-3.5" /> Takes minutes, not hours
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {starters.map(({ title, detail, icon: Icon, prompt }) => (
          <button
            key={title}
            type="button"
            disabled={createWorkflow.isPending}
            onClick={() => createFromPrompt(prompt)}
            className="group flex items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md disabled:opacity-60"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{title}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {detail}
              </span>
            </span>
            <ArrowUpRightIcon className="size-4 text-muted-foreground transition group-hover:text-primary" />
          </button>
        ))}
      </div>
    </section>
  );
};

export const WorkflowsHeader = ({ disabled }: { disabled?: boolean }) => {
  const router = useRouter();
  const createWorkflow = useCreateWorkflow();

  const handleCreate = () => {
    createWorkflow.mutate(undefined, {
      onSuccess: (data) => {
        router.push(`/workflows/${data.id}`);
      },
    });
  };

  return (
    <EntityHeader
      title="Workflows"
      description="Create and manage your workflows"
      onNew={handleCreate}
      newButtonLabel="New workflow"
      disabled={disabled}
      isCreating={createWorkflow.isPending}
    />
  );
};

export const WorkflowsPagination = () => {
  const workflows = useSuspenseWorkflows();
  const [params, setParams] = useWorkflowsParams();

  return (
    <EntityPagination
      disabled={workflows.isFetching}
      totalPages={workflows.data.totalPages}
      page={workflows.data.page}
      onPageChange={(page) => setParams({ ...params, page })}
    />
  );
};

export const WorkflowsContainer = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return (
    <EntityContainer
      header={<WorkflowsHeader />}
      search={<WorkflowsSearch />}
      pagination={<WorkflowsPagination />}
    >
      {children}
    </EntityContainer>
  );
};

export const WorkflowsLoading = () => {
  return <LoadingView message="Loading workflows..." />;
};

export const WorkflowsError = () => {
  return <ErrorView message="Error loading workflows" />;
};

export const WorkflowsEmpty = () => {
  const router = useRouter();
  const createWorkflow = useCreateWorkflow();

  const handleCreate = () => {
    createWorkflow.mutate(undefined, {
      onSuccess: (data) => {
        router.push(`/workflows/${data.id}`);
      },
    });
  };

  return (
    <EmptyView
      onNew={handleCreate}
      message="You haven't created any workflows yet. Get started by creating your first workflow"
    />
  );
};

type WorkflowRow = Workflow & {
  _count?: { nodes: number };
  executions?: { status: "RUNNING" | "SUCCESS" | "FAILED"; startedAt: Date }[];
};

const LAST_RUN_STYLE = {
  SUCCESS: "bg-green-500",
  FAILED: "bg-red-500",
  RUNNING: "bg-blue-500 animate-pulse",
} as const;

export const WorkflowItem = ({ data }: { data: WorkflowRow }) => {
  const router = useRouter();
  const removeWorkflow = useRemoveWorkflow();
  const duplicateWorkflow = useDuplicateWorkflow();
  const lastRun = data.executions?.[0];
  const nodeCount = data._count?.nodes ?? 0;

  const handleRemove = () => {
    removeWorkflow.mutate({ id: data.id });
  };

  const handleDuplicate = () => {
    duplicateWorkflow.mutate(
      { id: data.id },
      {
        onSuccess: (cloned) => {
          router.push(`/workflows/${cloned.id}`);
        },
      },
    );
  };

  return (
    <EntityItem
      href={`/workflows/${data.id}`}
      title={
        <span className="flex items-center gap-2">
          {data.name}
          {data.active && (
            <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-xs font-medium text-green-700 dark:text-green-400">
              Active
            </span>
          )}
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2">
          <span>
            {nodeCount} node{nodeCount === 1 ? "" : "s"}
          </span>
          <span>&bull;</span>
          {lastRun ? (
            <span className="flex items-center gap-1.5">
              <span
                className={`size-2 rounded-full ${LAST_RUN_STYLE[lastRun.status]}`}
              />
              Last run{" "}
              {formatDistanceToNow(lastRun.startedAt, { addSuffix: true })}
            </span>
          ) : (
            <span>Never run</span>
          )}
          <span>&bull;</span>
          <span>
            Updated {formatDistanceToNow(data.updatedAt, { addSuffix: true })}
          </span>
        </span>
      }
      image={
        <div className="size-8 flex items-center justify-center">
          <WorkflowIcon className="size-5 text-muted-foreground" />
        </div>
      }
      onRemove={handleRemove}
      isRemoving={removeWorkflow.isPending}
      onDuplicate={handleDuplicate}
      isDuplicating={duplicateWorkflow.isPending}
    />
  );
};

"use client";

import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { NodeStatus } from "@/components/react-flow/node-status-indicator";
import type { StepStatus } from "@/generated/prisma";
import { useTRPC } from "@/trpc/client";

export type RunStep = {
  nodeId: string;
  nodeName: string;
  status: StepStatus;
  output?: unknown;
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
};

type RunExecution = {
  id: string;
  status: "RUNNING" | "SUCCESS" | "FAILED";
  error: string | null;
  output: unknown;
  steps: RunStep[];
};

type RunContextValue = {
  execution: RunExecution | null;
  isRunning: boolean;
  /** Start following an execution (poll until it finishes). */
  follow: (executionId: string) => void;
  steps: Record<string, RunStep>;
};

const RunContext = createContext<RunContextValue>({
  execution: null,
  isRunning: false,
  follow: () => {},
  steps: {},
});

const STATUS_MAP: Record<StepStatus, NodeStatus> = {
  RUNNING: "loading",
  SUCCESS: "success",
  FAILED: "error",
  SKIPPED: "initial",
};

/** Per-node status store — notifies subscribers; React bails out when getSnapshot is unchanged. */
type StatusStore = {
  version: number;
  byNode: Map<string, StepStatus>;
  listeners: Set<() => void>;
};

const createStatusStore = (): StatusStore => ({
  version: 0,
  byNode: new Map(),
  listeners: new Set(),
});

function publishStatuses(store: StatusStore, steps: RunStep[] | undefined) {
  const next = new Map<string, StepStatus>();
  for (const step of steps ?? []) {
    next.set(step.nodeId, step.status);
  }

  let changed = next.size !== store.byNode.size;
  if (!changed) {
    for (const [id, status] of next) {
      if (store.byNode.get(id) !== status) {
        changed = true;
        break;
      }
    }
  }
  if (!changed) return;

  store.byNode = next;
  store.version += 1;
  for (const listener of store.listeners) listener();
}

const stepsSignature = (steps: RunStep[] | undefined) => {
  if (!steps?.length) return "";
  let sig = "";
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    sig += `${s.nodeId}:${s.status}:${s.finishedAt ? +new Date(s.finishedAt) : 0}|`;
  }
  return sig;
};

/**
 * Follows the editor's current/latest execution by polling while it runs.
 * Node badges subscribe via useSyncExternalStore so unchanged nodes do not re-render.
 */
export const RunProvider = ({
  workflowId,
  children,
}: {
  workflowId: string;
  children: ReactNode;
}) => {
  const trpc = useTRPC();
  const [followedId, setFollowedId] = useState<string | null>(null);
  const statusStore = useRef(createStatusStore()).current;

  const latest = useQuery({
    ...trpc.executions.latestForWorkflow.queryOptions({ workflowId }),
    // Only refresh the pointer while something is running; live query handles ticks.
    refetchInterval: (query) =>
      query.state.data?.status === "RUNNING" && !followedId ? 2500 : false,
    staleTime: 5_000,
  });

  const activeId =
    followedId ?? (latest.data?.status === "RUNNING" ? latest.data.id : null);

  const live = useQuery(
    trpc.executions.live.queryOptions(
      { id: activeId ?? "" },
      {
        enabled: !!activeId,
        refetchInterval: (query) =>
          query.state.data?.status === "RUNNING" ? 1200 : false,
        staleTime: 500,
      },
    ),
  );

  const rawExecution = ((activeId ? live.data : null) ??
    latest.data ??
    null) as RunExecution | null;

  // Push statuses into the external store (does not force React context re-render of all nodes).
  publishStatuses(statusStore, rawExecution?.steps);

  const stepsCache = useRef<{
    sig: string;
    map: Record<string, RunStep>;
  }>({ sig: "", map: {} });

  const steps = useMemo(() => {
    const list = rawExecution?.steps ?? [];
    const sig = stepsSignature(list);
    if (sig === stepsCache.current.sig) return stepsCache.current.map;
    const map = Object.fromEntries(list.map((step) => [step.nodeId, step]));
    stepsCache.current = { sig, map };
    return map;
  }, [rawExecution?.steps]);

  const follow = useCallback((executionId: string) => {
    setFollowedId(executionId);
  }, []);

  const executionMeta = useMemo(() => {
    if (!rawExecution) return null;
    return {
      id: rawExecution.id,
      status: rawExecution.status,
      error: rawExecution.error,
      output: rawExecution.output,
    };
  }, [
    rawExecution?.id,
    rawExecution?.status,
    rawExecution?.error,
    rawExecution?.output,
  ]);

  const value = useMemo<RunContextValue>(
    () => ({
      execution: executionMeta
        ? { ...executionMeta, steps: rawExecution?.steps ?? [] }
        : null,
      isRunning: executionMeta?.status === "RUNNING",
      follow,
      steps,
    }),
    [executionMeta, follow, steps, rawExecution?.steps],
  );

  return (
    <StatusStoreContext.Provider value={statusStore}>
      <RunContext.Provider value={value}>{children}</RunContext.Provider>
    </StatusStoreContext.Provider>
  );
};

const StatusStoreContext = createContext<StatusStore | null>(null);

export const useRun = () => useContext(RunContext);

export const useNodeRun = (nodeId: string): RunStep | undefined =>
  useContext(RunContext).steps[nodeId];

/**
 * Subscribe to a single node's run status without re-rendering on unrelated step updates.
 */
export const useNodeStatus = (nodeId: string): NodeStatus => {
  const store = useContext(StatusStoreContext);

  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!store) return () => {};
      store.listeners.add(onChange);
      return () => {
        store.listeners.delete(onChange);
      };
    },
    [store],
  );

  const getSnapshot = useCallback(() => {
    if (!store) return "initial" as NodeStatus;
    const status = store.byNode.get(nodeId);
    return status ? STATUS_MAP[status] : ("initial" as NodeStatus);
  }, [store, nodeId]);

  return useSyncExternalStore(subscribe, getSnapshot, () => "initial");
};

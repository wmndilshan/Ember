import "server-only";
import { NonRetriableError } from "inngest";
import type { CredentialType } from "@/generated/prisma";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";
import type { NodeData } from "../types";
import { EMPTY_GRAPH, type WorkflowGraph } from "./ai-graph";
import { renderTemplate } from "./template";

export type WorkflowContext = Record<string, unknown>;

/** The subset of Inngest's `step` the engine needs; the inline runner provides an in-process shim. */
export type StepTools = {
  run: <T>(id: string, fn: () => Promise<T>) => Promise<T>;
  sleep: (id: string, ms: number) => Promise<unknown>;
};

/** Records per-node progress (persisted to ExecutionStep, or a no-op for test runs). */
export type Recorder = {
  start: (nodeId: string) => Promise<void>;
  success: (nodeId: string, output: unknown) => Promise<void>;
  fail: (nodeId: string, message: string) => Promise<void>;
  skip: (nodeId: string) => Promise<void>;
};

export const noopRecorder: Recorder = {
  start: async () => {},
  success: async () => {},
  fail: async () => {},
  skip: async () => {},
};

export type ExecutorParams = {
  data: NodeData;
  nodeId: string;
  userId: string;
  context: WorkflowContext;
  step: StepTools;
  recorder: Recorder;
  /** Needed by nodes that read their connected sub-nodes (the AI Agent). */
  workflowId?: string;
  graph?: WorkflowGraph;
};

export type ExecutorResult = {
  context: WorkflowContext;
  /** The node's own output (what the Output pane shows). */
  output?: unknown;
  /** Output handles to follow. Omit to follow every outgoing edge. */
  branches?: string[];
};

export type NodeExecutor = (params: ExecutorParams) => Promise<ExecutorResult>;

export type Helpers = {
  /** Render a Handlebars template against the workflow context (and `secrets`). */
  render: (template: string | undefined) => string;
  /** Fetch and decrypt a stored secret, verifying it belongs to the user and has the expected type. */
  secret: (credentialId: unknown, type: CredentialType) => Promise<string>;
  /** Same as `secret` but parses the stored JSON value. */
  jsonSecret: <J>(credentialId: unknown, type: CredentialType) => Promise<J>;
};

export type RunArgs<T extends NodeData> = Helpers & {
  data: T;
  nodeId: string;
  userId: string;
  workflowId: string;
  graph: WorkflowGraph;
  context: WorkflowContext;
  step: StepTools;
};

/** `display` overrides what the Output pane shows (triggers show their payload). */
export type RunResult =
  | { output?: unknown; branches?: string[]; display?: unknown }
  | undefined;

/** Per-node settings stored under `data.__settings`. */
export type NodeSettings = {
  name?: string;
  notes?: string;
  continueOnError?: boolean;
  retries?: number;
};

export const readSettings = (data: NodeData): NodeSettings =>
  (typeof data.__settings === "object" && data.__settings
    ? data.__settings
    : {}) as NodeSettings;

export const fail = (message: string): never => {
  throw new NonRetriableError(message);
};

/** Throw a NonRetriableError unless every listed field has a value. */
export const requireFields = (
  node: string,
  data: NodeData,
  fields: Record<string, string>,
) => {
  for (const [key, label] of Object.entries(fields)) {
    const value = data[key];
    if (value === undefined || value === null || String(value).trim() === "") {
      fail(`${node}: ${label} is required`);
    }
  }
};

const loadSecrets = async (userId: string) => {
  const rows = await prisma.credential.findMany({
    where: { userId, type: "SECRET" },
  });
  return Object.fromEntries(rows.map((row) => [row.name, decrypt(row.value)]));
};

/**
 * Template and secret helpers bound to one node's data and the run's context. Secrets are only
 * loaded when a template might reference them and are never written to the workflow context.
 */
export const createHelpers = async (opts: {
  name: string;
  data: NodeData;
  userId: string;
  context: WorkflowContext;
}): Promise<Helpers> => {
  const { name, data, userId, context } = opts;
  const secrets = JSON.stringify(data).includes("secrets")
    ? await loadSecrets(userId)
    : {};

  const resolveCredential = async (
    credentialId: unknown,
    type: CredentialType,
  ) => {
    if (typeof credentialId !== "string" || !credentialId) {
      return fail(`${name}: a ${type} secret must be selected`);
    }
    const credential = await prisma.credential.findFirst({
      where: { id: credentialId, userId, type },
    });
    if (!credential) return fail(`${name}: selected secret was not found`);
    return decrypt(credential.value);
  };

  return {
    render: (template) =>
      template ? renderTemplate(template, { ...context, secrets }) : "",
    secret: resolveCredential,
    jsonSecret: async <J>(id: unknown, type: CredentialType) => {
      const raw = await resolveCredential(id, type);
      try {
        return JSON.parse(raw) as J;
      } catch {
        return fail(`${name}: stored secret is not valid JSON`);
      }
    },
  };
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Wraps a node's `run` function with the shared lifecycle: step recording,
 * secret/template helpers, retries, continue-on-error, and storing the output
 * in the workflow context under `variableName`.
 *
 * Errors are captured inside the step and re-thrown outside it, so behaviour is
 * identical whether the step is durable (Inngest) or in-process (inline).
 */
export const createExecutor = <T extends NodeData = NodeData>(options: {
  name: string;
  defaultVariable?: string;
  /** Run inside one step (default). Disable for nodes that call step tools themselves. */
  inStep?: boolean;
  run: (args: RunArgs<T>) => Promise<RunResult>;
}): NodeExecutor => {
  return async ({
    data,
    nodeId,
    userId,
    context,
    step,
    recorder,
    workflowId,
    graph,
  }) => {
    await recorder.start(nodeId);
    const settings = readSettings(data);
    const maxAttempts =
      Math.min(Math.max(Number(settings.retries) || 0, 0), 5) + 1;

    const attemptOnce = async () => {
      const helpers = await createHelpers({
        name: options.name,
        data,
        userId,
        context,
      });
      return options.run({
        ...helpers,
        data: data as T,
        nodeId,
        userId,
        workflowId: workflowId ?? "",
        graph: graph ?? EMPTY_GRAPH,
        context,
        step,
      });
    };

    const execute = async (): Promise<{
      result?: RunResult;
      error?: string;
    }> => {
      for (let attempt = 1; ; attempt++) {
        try {
          return { result: await attemptOnce() };
        } catch (error) {
          const retryable = !(error instanceof NonRetriableError);
          if (attempt >= maxAttempts || !retryable) {
            return {
              error: error instanceof Error ? error.message : String(error),
            };
          }
          await sleep(500 * attempt);
        }
      }
    };

    const { result, error } =
      options.inStep === false
        ? await execute()
        : await step.run(`${options.name}:${nodeId}`, execute);

    const variableName =
      (typeof data.variableName === "string" && data.variableName) ||
      options.defaultVariable;

    if (error !== undefined) {
      await recorder.fail(nodeId, error);
      if (settings.continueOnError) {
        const output = { error };
        return {
          context: variableName
            ? { ...context, [variableName]: output }
            : context,
          output,
        };
      }
      throw new NonRetriableError(error);
    }

    const output = result?.output;
    await recorder.success(nodeId, result?.display ?? output ?? null);

    return {
      context:
        variableName && output !== undefined
          ? { ...context, [variableName]: output }
          : context,
      output: result?.display ?? output,
      branches: result?.branches,
    };
  };
};

/** Triggers only start a run; their payload is already in the initial context. */
export const createTriggerExecutor = (name: string): NodeExecutor =>
  createExecutor({
    name,
    run: async ({ context }) => ({ display: context }),
  });

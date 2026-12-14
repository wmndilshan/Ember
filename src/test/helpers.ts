import { vi } from "vitest";
import { inlineStep } from "@/engine/inline-step";
import { noopRecorder } from "@/features/nodes/_shared/executor";
import { getExecutor } from "@/features/nodes/registry/executors";
import type { NodeType } from "@/generated/prisma";

/** Run one node with the in-process step shim and no persistence. */
export const runNode = (
  type: NodeType,
  data: Record<string, unknown>,
  context: Record<string, unknown> = {},
  userId = "user-1",
) =>
  getExecutor(type)({
    data,
    nodeId: "n1",
    userId,
    context,
    step: inlineStep,
    recorder: noopRecorder,
  });

export type FetchCall = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
};

/** Replace global fetch; `respond` maps a request to a JSON payload (or a full Response). */
export const stubFetch = (
  respond: (call: FetchCall) => unknown = () => ({ ok: true }),
) => {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: URL | string, init: RequestInit = {}) => {
      const raw = typeof init.body === "string" ? init.body : undefined;
      let body: unknown = raw;
      try {
        body = raw ? JSON.parse(raw) : undefined;
      } catch {
        /* keep raw */
      }
      const call: FetchCall = {
        url: String(input),
        method: init.method ?? "GET",
        headers: Object.fromEntries(
          Object.entries((init.headers as Record<string, string>) ?? {}).map(
            ([k, v]) => [k.toLowerCase(), v],
          ),
        ),
        body,
      };
      calls.push(call);
      const result = respond(call);
      if (result instanceof Response) return result;
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return calls;
};

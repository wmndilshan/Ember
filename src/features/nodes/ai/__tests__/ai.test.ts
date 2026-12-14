import { describe, expect, it, vi } from "vitest";
import { inlineStep } from "@/engine/inline-step";
import { store } from "@/test/fake-db";
import { noopRecorder } from "../../_shared/executor";
import { appendMessages, clearSession, loadHistory } from "../memory";
import { evaluateExpression } from "../tools/calculator/evaluate";
import { resolveToolUrl } from "../tools/http/builder";

// Chat models are replaced by a scripted mock so no network or API key is needed.
const modelCalls: unknown[] = [];
let script: (() => unknown)[] = [];
vi.mock("../providers", () => ({
  // A minimal LanguageModelV2: only doGenerate is needed because the agent uses generateText.
  createChatModel: () => ({
    specificationVersion: "v2",
    provider: "mock",
    modelId: "mock-model",
    supportedUrls: {},
    doGenerate: async (options: unknown) => {
      modelCalls.push(options);
      const next = script.shift();
      if (!next) throw new Error("mock model script exhausted");
      return next();
    },
    doStream: async () => {
      throw new Error("streaming is not used");
    },
  }),
  createEmbeddingModel: () => {
    throw new Error("not used");
  },
}));

const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };
const reply = (text: string) => () => ({
  content: [{ type: "text", text }],
  finishReason: "stop",
  usage,
  warnings: [],
});
const toolCall = (toolName: string, input: unknown) => () => ({
  content: [
    {
      type: "tool-call",
      toolCallId: `call-${Math.random()}`,
      toolName,
      input: JSON.stringify(input),
    },
  ],
  finishReason: "tool-calls",
  usage,
  warnings: [],
});

const U = "user-1";
const W = "wf-1";
const node = (
  id: string,
  type: string,
  data: Record<string, unknown> = {},
) => ({ id, type, data });
const edge = (from: string, to: string, handle: string) => ({
  fromNodeId: from,
  toNodeId: to,
  fromOutput: "ai-out",
  toInput: handle,
});

const runAgent = async (
  graphNodes: ReturnType<typeof node>[],
  connections: ReturnType<typeof edge>[],
  data: Record<string, unknown> = {},
  context: Record<string, unknown> = {},
) => {
  const { getExecutor } = await import("../../registry/executors");
  return getExecutor("AI_AGENT" as never)({
    data: { variableName: "agent", prompt: "{{chat.text}}", ...data },
    nodeId: "agent",
    userId: U,
    workflowId: W,
    graph: { nodes: [node("agent", "AI_AGENT"), ...graphNodes], connections },
    context: {
      chat: { text: "What is 6 times 7?", sessionId: "s1" },
      ...context,
    },
    step: inlineStep,
    recorder: noopRecorder,
  });
};

const model = (extra: Record<string, unknown> = {}) =>
  node("m", "LM_OPENAI", {
    credentialId: "c1",
    model: "gpt-4o-mini",
    ...extra,
  });

describe("calculator", () => {
  it.each([
    ["1 + 2 * 3", 7],
    ["(1 + 2) * 3", 9],
    ["2 ^ 3 ^ 2", 512],
    ["-4 + 10", 6],
    ["10 % 4", 2],
    ["sqrt(16) + max(1, 5)", 9],
    ["12.5 * 4 / 5", 10],
    ["pi * 2", Math.PI * 2],
  ])("%s = %s", (expr, expected) =>
    expect(evaluateExpression(expr)).toBeCloseTo(expected as number),
  );

  it.each([
    "",
    "1 +",
    "2 / 0",
    "foo(1)",
    "1; process.exit()",
    "constructor",
    "(1 + 2",
  ])("rejects %j", (expr) => {
    expect(() => evaluateExpression(expr)).toThrow();
  });
});

describe("resolveToolUrl", () => {
  const base = "https://api.example.com/v1";
  it("joins relative paths under the base", () => {
    expect(resolveToolUrl(base, "/weather").toString()).toBe(
      "https://api.example.com/v1/weather",
    );
    expect(resolveToolUrl(base, "weather/today").toString()).toBe(
      "https://api.example.com/v1/weather/today",
    );
    expect(resolveToolUrl(base, undefined).toString()).toBe(
      "https://api.example.com/v1/",
    );
  });
  it.each([
    "https://evil.test/x",
    "//evil.test/x",
    "/../admin",
    "/a/../../b",
    "javascript:alert(1)",
    "\\evil",
  ])("refuses %s", (path) => {
    expect(() => resolveToolUrl(base, path)).toThrow();
  });
});

describe("conversation memory", () => {
  it("returns the latest messages oldest-first within the window", async () => {
    await appendMessages(U, W, "s", [
      { role: "user", content: "one" },
      { role: "assistant", content: "two" },
    ]);
    await appendMessages(U, W, "s", [
      { role: "user", content: "three" },
      { role: "assistant", content: "four" },
    ]);
    expect((await loadHistory(U, W, "s", 3)).map((m) => m.content)).toEqual([
      "two",
      "three",
      "four",
    ]);
  });

  it("is isolated per user, workflow and session", async () => {
    await appendMessages(U, W, "s", [{ role: "user", content: "mine" }]);
    expect(await loadHistory("other-user", W, "s", 10)).toEqual([]);
    expect(await loadHistory(U, "other-workflow", "s", 10)).toEqual([]);
    expect(await loadHistory(U, W, "other-session", 10)).toEqual([]);
  });

  it("clears one session only", async () => {
    await appendMessages(U, W, "a", [{ role: "user", content: "x" }]);
    await appendMessages(U, W, "b", [{ role: "user", content: "y" }]);
    expect(await clearSession(U, W, "a")).toBe(1);
    expect(await loadHistory(U, W, "b", 10)).toHaveLength(1);
  });
});

describe("AI Agent", () => {
  const withCredential = async () => {
    const { addCredential } = await import("@/test/fake-db");
    addCredential({
      id: "c1",
      userId: U,
      type: "OPENAI",
      name: "k",
      value: "sk-test",
    });
    script = [];
    modelCalls.length = 0;
  };

  it("answers directly without tools", async () => {
    await withCredential();
    script = [reply("Hello there")];
    const { context } = await runAgent(
      [model()],
      [edge("m", "agent", "ai_model")],
    );
    expect(context.agent).toMatchObject({
      text: "Hello there",
      toolCallCount: 0,
    });
  });

  it("requires a connected model", async () => {
    await withCredential();
    await expect(runAgent([], [])).rejects.toThrow(/connect a chat model/i);
  });

  it("calls a tool, feeds the result back, and returns the final answer", async () => {
    await withCredential();
    script = [
      toolCall("calculator", { expression: "6 * 7" }),
      reply("It is 42."),
    ];
    const { context } = await runAgent(
      [model(), node("calc", "TOOL_CALCULATOR")],
      [edge("m", "agent", "ai_model"), edge("calc", "agent", "ai_tool")],
    );
    const out = context.agent as {
      text: string;
      toolCallCount: number;
      steps: {
        toolCalls: { tool: string }[];
        toolResults: { output: { result: number } }[];
      }[];
    };
    expect(out.text).toBe("It is 42.");
    expect(out.toolCallCount).toBe(1);
    expect(out.steps[0].toolCalls[0].tool).toBe("calculator");
    expect(out.steps[0].toolResults[0].output).toEqual({ result: 42 });
    // The second model call saw the tool result.
    expect(JSON.stringify(modelCalls[1])).toContain("42");
  });

  it("lets the model recover from a tool error", async () => {
    await withCredential();
    script = [
      toolCall("calculator", { expression: "1 / 0" }),
      reply("That is undefined."),
    ];
    const { context } = await runAgent(
      [model(), node("calc", "TOOL_CALCULATOR")],
      [edge("m", "agent", "ai_model"), edge("calc", "agent", "ai_tool")],
    );
    const out = context.agent as {
      text: string;
      steps: { toolResults: { output: { error: string } }[] }[];
    };
    expect(out.steps[0].toolResults[0].output.error).toMatch(
      /division by zero/i,
    );
    expect(out.text).toBe("That is undefined.");
  });

  it("stops after the maximum number of steps", async () => {
    await withCredential();
    script = Array.from({ length: 10 }, () =>
      toolCall("calculator", { expression: "1+1" }),
    );
    const { context } = await runAgent(
      [model(), node("calc", "TOOL_CALCULATOR")],
      [edge("m", "agent", "ai_model"), edge("calc", "agent", "ai_tool")],
      { maxIterations: 3 },
    );
    expect(modelCalls).toHaveLength(3);
    expect((context.agent as { text: string }).text).toMatch(
      /stopped after 3 steps/i,
    );
  });

  it("remembers the conversation per session", async () => {
    await withCredential();
    const mem = node("mem", "MEMORY_CONVERSATION", {
      sessionId: "{{chat.sessionId}}",
      windowSize: 10,
    });
    const connections = [
      edge("m", "agent", "ai_model"),
      edge("mem", "agent", "ai_memory"),
    ];

    script = [reply("Nice to meet you, Ada.")];
    await runAgent(
      [model(), mem],
      connections,
      {},
      { chat: { text: "My name is Ada", sessionId: "chat-1" } },
    );
    expect(store.messages.map((m) => `${m.role}:${m.content}`)).toEqual([
      "user:My name is Ada",
      "assistant:Nice to meet you, Ada.",
    ]);

    script = [reply("Your name is Ada.")];
    await runAgent(
      [model(), mem],
      connections,
      {},
      { chat: { text: "What is my name?", sessionId: "chat-1" } },
    );
    expect(JSON.stringify(modelCalls[1])).toContain("My name is Ada");

    // A different session starts fresh.
    script = [reply("I don't know.")];
    await runAgent(
      [model(), mem],
      connections,
      {},
      { chat: { text: "What is my name?", sessionId: "chat-2" } },
    );
    expect(JSON.stringify(modelCalls[2])).not.toContain("My name is Ada");
  });

  it("rejects an empty prompt with a helpful message", async () => {
    await withCredential();
    await expect(
      runAgent(
        [model()],
        [edge("m", "agent", "ai_model")],
        {},
        { chat: { text: "", sessionId: "s" } },
      ),
    ).rejects.toThrow(/prompt is empty/i);
  });

  it("runs another node as a tool with the model's inputs", async () => {
    await withCredential();
    script = [
      toolCall("tomorrow", { date: "2026-01-01T00:00:00Z" }),
      reply("Done."),
    ];
    const dateTool = node("t", "TOOL_NODE", {
      toolName: "tomorrow",
      description: "Returns the day after a date",
      nodeType: "DATETIME",
      inputs: [{ key: "date", value: "The starting date" }],
      parameters: JSON.stringify({
        variableName: "d",
        operation: "add",
        base: "{{input.date}}",
        amount: 1,
        unit: "days",
      }),
    });
    const { context } = await runAgent(
      [model(), dateTool],
      [edge("m", "agent", "ai_model"), edge("t", "agent", "ai_tool")],
    );
    const out = context.agent as {
      steps: {
        toolResults: { output: { ok: boolean; result: { date: string } } }[];
      }[];
    };
    expect(out.steps[0].toolResults[0].output.ok).toBe(true);
    expect(out.steps[0].toolResults[0].output.result.date).toBe("2026-01-02");
  });

  it("refuses node types that are not allowed as tools", async () => {
    await withCredential();
    const badTool = node("t", "TOOL_NODE", {
      toolName: "x",
      description: "d",
      nodeType: "SET",
      parameters: "{}",
    });
    await expect(
      runAgent(
        [model(), badTool],
        [edge("m", "agent", "ai_model"), edge("t", "agent", "ai_tool")],
      ),
    ).rejects.toThrow(/cannot be used as a tool/);
  });
});

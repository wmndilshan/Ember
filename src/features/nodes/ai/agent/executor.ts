import { generateText, type ModelMessage, stepCountIs } from "ai";
import { AI_HANDLES, connectedSubNodes } from "../../_shared/ai-graph";
import {
  createExecutor,
  createHelpers,
  fail,
  requireFields,
} from "../../_shared/executor";
import { asBool } from "../../_shared/params";
import {
  buildMemoryRuntime,
  buildModelRuntime,
  buildToolRuntime,
} from "../subnodes/registry";
import type { BuildContext, ToolRuntime } from "../subnodes/types";

const DEFAULT_SYSTEM =
  "You are a helpful assistant. Use the available tools when they help you answer accurately.";

type StepSummary = {
  text: string;
  toolCalls: { tool: string; input: unknown }[];
  toolResults: { tool: string; output: unknown }[];
};

/** Tool names must be unique and safe for model APIs. */
const uniqueName = (raw: string, taken: Set<string>) => {
  const base = raw.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60) || "tool";
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}_${i}`;
  taken.add(name);
  return name;
};

export const executor = createExecutor<{
  prompt?: string;
  systemMessage?: string;
  maxIterations?: string | number;
  returnSteps?: boolean | string;
}>({
  name: "ai-agent",
  defaultVariable: "agent",
  run: async ({ data, userId, workflowId, graph, context, nodeId, render }) => {
    requireFields("AI Agent", data, { prompt: "Prompt" });
    const prompt = render(data.prompt).trim();
    if (!prompt)
      fail(
        "AI Agent: the prompt is empty. Check that the variable it uses has a value.",
      );

    const buildFor = async (node: {
      id: string;
      type: string;
      data: Record<string, unknown>;
    }): Promise<BuildContext> => ({
      ...(await createHelpers({
        name: node.type,
        data: node.data,
        userId,
        context,
      })),
      data: node.data,
      nodeId: node.id,
      userId,
      workflowId,
      context,
      graph,
    });

    const [modelNode] = connectedSubNodes(graph, nodeId, AI_HANDLES.model);
    if (!modelNode) fail("AI Agent: connect a chat model to the Model input.");
    const model = await buildModelRuntime(
      modelNode.type,
      await buildFor(modelNode),
    );

    const memoryNode = connectedSubNodes(graph, nodeId, AI_HANDLES.memory)[0];
    const memory = memoryNode
      ? await buildMemoryRuntime(memoryNode.type, await buildFor(memoryNode))
      : undefined;

    const taken = new Set<string>();
    const tools: Record<string, ToolRuntime["tool"]> = {};
    for (const toolNode of connectedSubNodes(graph, nodeId, AI_HANDLES.tool)) {
      const runtime = await buildToolRuntime(
        toolNode.type,
        await buildFor(toolNode),
      );
      tools[uniqueName(runtime.name, taken)] = runtime.tool;
    }

    const history = memory ? await memory.load() : [];
    const messages: ModelMessage[] = [
      ...history,
      { role: "user", content: prompt },
    ];
    const maxSteps = Math.max(1, Math.min(Number(data.maxIterations) || 8, 25));

    const result = await generateText({
      model: model.model,
      system: render(data.systemMessage) || DEFAULT_SYSTEM,
      messages,
      tools,
      stopWhen: stepCountIs(maxSteps),
      ...(model.temperature !== undefined
        ? { temperature: model.temperature }
        : {}),
      ...(model.maxOutputTokens
        ? { maxOutputTokens: model.maxOutputTokens }
        : {}),
    });

    const steps: StepSummary[] = result.steps.map((s) => ({
      text: s.text,
      toolCalls: s.toolCalls.map((c) => ({ tool: c.toolName, input: c.input })),
      toolResults: s.toolResults.map((r) => ({
        tool: r.toolName,
        output: r.output,
      })),
    }));
    const toolCallCount = steps.reduce((n, s) => n + s.toolCalls.length, 0);
    const reachedLimit = result.steps.length >= maxSteps && !result.text.trim();
    const text =
      result.text.trim() ||
      (reachedLimit
        ? `The agent stopped after ${maxSteps} steps without a final answer.`
        : "");

    if (memory && text) {
      await memory.save([
        { role: "user", content: prompt },
        { role: "assistant", content: text },
      ]);
    }

    return {
      output: {
        text,
        ...(asBool(data.returnSteps ?? true) ? { steps } : {}),
        toolCallCount,
        model: model.label,
        ...(memory ? { sessionId: memory.sessionId } : {}),
        usage: {
          inputTokens: result.totalUsage?.inputTokens ?? 0,
          outputTokens: result.totalUsage?.outputTokens ?? 0,
          totalTokens: result.totalUsage?.totalTokens ?? 0,
        },
      },
    };
  },
});

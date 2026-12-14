import {
  END,
  isGraphInterrupt,
  type MemorySaver,
  START,
  StateGraph,
} from "@langchain/langgraph";
import {
  AIMessage,
  BaseMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { LLM } from "../llm/LLM";
import { WORKFLOW_BUILDER_SYSTEM_PROMPT } from "../prompts/builder-prompt";
import { allWorkflowTools } from "../tools";
import {
  WorkflowBuilderState,
  WorkflowBuilderStateAnnotation,
} from "./state";
import { createBoundedMemorySaver } from "./lru-memory-saver";

// Persist across Next.js hot reloads; LRU-bounded to limit process memory.
const globalForBuilder = globalThis as typeof globalThis & {
  __emberWorkflowCheckpointer?: MemorySaver;
};
const checkpointer =
  globalForBuilder.__emberWorkflowCheckpointer ??
  createBoundedMemorySaver(24);
globalForBuilder.__emberWorkflowCheckpointer = checkpointer;

const toolMap = new Map(allWorkflowTools.map((t) => [t.name, t]));

async function agentNode(state: WorkflowBuilderState) {
  const model = (await LLM.resolveModelForUser(
    state.userId,
    state.providerConfig ?? undefined,
  )) as any;
  const modelWithTools = model.bindTools
    ? model.bindTools(allWorkflowTools)
    : model;

  const contextPrompt = `${WORKFLOW_BUILDER_SYSTEM_PROMPT}

CURRENT WORKFLOW SESSION:
Workflow ID: ${state.workflowId}
User ID: ${state.userId}

Always ensure you provide workflowId="${state.workflowId}" and userId="${state.userId}" when invoking workflow tools.`;

  const messages: BaseMessage[] = [
    new SystemMessage(contextPrompt),
    ...state.messages,
  ];

  const response = await modelWithTools.invoke(messages);
  return {
    messages: [response],
  };
}

async function toolsNode(state: WorkflowBuilderState) {
  const lastMessage = state.messages[state.messages.length - 1] as AIMessage;
  const toolCalls = lastMessage.tool_calls || [];
  const results: ToolMessage[] = [];

  for (const call of toolCalls) {
    const targetTool = (toolMap as Map<string, any>).get(call.name);
    if (!targetTool) {
      results.push(
        new ToolMessage({
          tool_call_id: call.id || call.name,
          name: call.name,
          content: JSON.stringify({ error: `Tool "${call.name}" not found.` }),
        }),
      );
      continue;
    }

    const args = {
      workflowId: state.workflowId,
      userId: state.userId,
      ...(call.args || {}),
    };

    try {
      const output = await targetTool.invoke(args);
      results.push(
        new ToolMessage({
          tool_call_id: call.id || call.name,
          name: call.name,
          content: typeof output === "string" ? output : JSON.stringify(output),
        }),
      );
    } catch (err: unknown) {
      // Must bubble up so LangGraph can pause for human approval.
      if (isGraphInterrupt(err)) {
        throw err;
      }
      results.push(
        new ToolMessage({
          tool_call_id: call.id || call.name,
          name: call.name,
          content: JSON.stringify({ error: String(err) }),
        }),
      );
    }
  }

  return {
    messages: results,
  };
}

function shouldContinue(state: WorkflowBuilderState) {
  const lastMessage = state.messages[state.messages.length - 1];
  if (
    lastMessage &&
    "tool_calls" in lastMessage &&
    Array.isArray(lastMessage.tool_calls) &&
    lastMessage.tool_calls.length > 0
  ) {
    return "toolsNode";
  }
  return END;
}

const workflow = new StateGraph(WorkflowBuilderStateAnnotation)
  .addNode("agentNode", agentNode)
  .addNode("toolsNode", toolsNode)
  .addEdge(START, "agentNode")
  .addConditionalEdges("agentNode", shouldContinue, {
    toolsNode: "toolsNode",
    [END]: END,
  })
  .addEdge("toolsNode", "agentNode");

export const workflowBuilderGraph = workflow.compile({ checkpointer });


import { Command } from "@langchain/langgraph";
import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  isAIMessage,
  isAIMessageChunk,
} from "@langchain/core/messages";
import { createId } from "@paralleldrive/cuid2";
import { workflowBuilderGraph } from "../graph/builder-agent";
import type { LLMConfig } from "../llm/LLM";
import { toolsNodeIncludesMutation } from "../mutating-tools";
import { workflowChatStorage } from "../storage/local-chat-storage";
import type { WorkflowChatMessage, WorkflowHitlAction } from "../types";

function messageType(msg: object): string {
  const typed = msg as {
    _getType?: () => string;
    getType?: () => string;
    type?: string;
  };
  return typed._getType?.() || typed.getType?.() || typed.type || "";
}

/** Only stream model prose — never ToolMessage JSON or empty tool-call shells. */
function assistantTextFromMessage(msg: unknown): string | null {
  if (!msg || typeof msg !== "object") return null;
  if ("tool_call_id" in msg) return null;

  const isAi =
    isAIMessage(msg as never) ||
    isAIMessageChunk(msg as never) ||
    msg instanceof AIMessage ||
    msg instanceof AIMessageChunk ||
    messageType(msg) === "ai" ||
    messageType(msg) === "AIMessageChunk";
  if (!isAi) return null;

  const content = (msg as { content?: unknown }).content;
  if (typeof content === "string" && content.trim()) return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) {
          return String((part as { text?: unknown }).text ?? "");
        }
        return "";
      })
      .join("");
    return text.trim() ? text : null;
  }
  return null;
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null;

interface ActionRequest {
  name?: string;
  description?: string;
  args?: Record<string, unknown>;
}

export function findInterrupt(value: unknown, seen = new Set<object>()): unknown {
  if (!isObject(value)) return undefined;
  if (seen.has(value)) return undefined;
  seen.add(value);

  if (Object.prototype.hasOwnProperty.call(value, "__interrupt__")) {
    return (value as Record<string, unknown>).__interrupt__;
  }
  if (Object.prototype.hasOwnProperty.call(value, "interruptResult")) {
    return (value as Record<string, unknown>).interruptResult;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      const interrupt = findInterrupt(entry, seen);
      if (interrupt !== undefined) return interrupt;
    }
    return undefined;
  }

  for (const [key, child] of Object.entries(value)) {
    if (key === "content") continue;
    const interrupt = findInterrupt(child, seen);
    if (interrupt !== undefined) return interrupt;
  }

  return undefined;
}

export function describeInterrupt(rawInterrupt: unknown) {
  const requests: unknown[] = Array.isArray(rawInterrupt) ? rawInterrupt : [rawInterrupt];
  const first: JsonObject = isObject(requests[0]) ? requests[0] : {};
  const value: JsonObject = isObject(first.value) ? (first.value as JsonObject) : first;
  const actionRequests: ActionRequest[] = Array.isArray(value.actionRequests)
    ? (value.actionRequests as ActionRequest[])
    : [];

  return {
    interruptId: typeof first.id === "string" ? first.id : undefined,
    actionRequests,
    value,
  };
}

export interface ChatStreamParams {
  workflowId: string;
  userId: string;
  threadId?: string;
  message?: string;
  providerConfig?: LLMConfig;
  resumeDecision?: unknown;
  resumePayload?: Record<string, unknown>;
  hitlMessageId?: string;
  signal?: AbortSignal;
}

export async function* runWorkflowBuilderChatStream(params: ChatStreamParams) {
  const {
    workflowId,
    userId,
    providerConfig,
    resumeDecision,
    resumePayload,
    hitlMessageId,
    signal,
  } = params;

  const threadId = params.threadId || `thread_${createId()}`;
  const isResume = resumeDecision !== undefined && resumeDecision !== null;
  const rawMessage = params.message?.trim() || "";

  yield {
    event: "start",
    data: { threadId },
  };

  if (!isResume && rawMessage) {
    // Record user message to local folder storage
    const userMessage: WorkflowChatMessage = {
      id: createId(),
      workflowId,
      threadId,
      role: "user",
      content: rawMessage,
      createdAt: new Date().toISOString(),
    };
    await workflowChatStorage.saveMessages(workflowId, threadId, [userMessage]);
  } else if (isResume && hitlMessageId) {
    const dec =
      (resumeDecision as { decisions?: Array<{ type?: string }> })?.decisions?.[0]?.type ||
      (typeof resumeDecision === "string" ? resumeDecision : "approved");
    await workflowChatStorage.updateHitlDecision(
      workflowId,
      threadId,
      hitlMessageId,
      dec === "approve" ? "approved" : "rejected",
    );
  }

  const decType: "approve" | "reject" =
    (resumeDecision as { decisions?: Array<{ type?: "approve" | "reject" }> })
      ?.decisions?.[0]?.type === "reject" ||
    resumeDecision === "reject" ||
    (resumeDecision as { type?: string })?.type === "reject"
      ? "reject"
      : "approve";

  // interrupt() returns whatever we pass to Command.resume — keep it simple.
  const resumeValue = decType === "approve" ? "approve" : "reject";

  const input: any = isResume
    ? new Command({
        resume: resumeValue,
        update: {
          humanDecision: true,
          providerConfig: providerConfig ?? null,
          resumePayload: {
            ...(resumePayload ?? {}),
            type: decType,
          },
        },
      })
    : {
        messages: [new HumanMessage(rawMessage)],
        workflowId,
        userId,
        providerConfig: providerConfig ?? null,
        humanDecision: false,
        resumePayload: null,
      };

  const config = {
    configurable: { thread_id: threadId, userId, workflowId },
    recursionLimit: 50,
    signal,
  };

  let assistantContent = "";
  let assistantThinking = "";
  let interruptMessageId: string | undefined;
  let workflowWasUpdated = false;

  try {
    const stream = await workflowBuilderGraph.stream(input, {
      ...config,
      streamMode: ["messages", "updates"],
    });

    for await (const chunk of stream) {
      if (signal?.aborted) break;

      // Check chunk type first — avoid deep interrupt walks on every token chunk.
      if (Array.isArray(chunk) && chunk.length >= 2) {
        const mode = chunk[0];
        const payload = chunk[1];

        if (mode === "messages") {
          const msg = Array.isArray(payload) ? payload[0] : payload;
          const content = assistantTextFromMessage(msg);
          if (content) {
            assistantContent += content;
            yield {
              event: "token",
              data: { content },
            };
          }
          continue;
        }

        if (mode === "updates") {
          const rawInterrupt = findInterrupt(payload);
          if (rawInterrupt !== undefined) {
            if (!interruptMessageId) {
              const interruptDetails = describeInterrupt(rawInterrupt);
              interruptMessageId = createId();
              const primaryAction = interruptDetails.actionRequests[0];

              const hitlAction: WorkflowHitlAction = {
                id: interruptMessageId,
                interruptId: interruptDetails.interruptId,
                toolName: primaryAction?.name || "workflow_action",
                toolDescription:
                  primaryAction?.description ||
                  "This change needs your confirmation.",
                summary:
                  primaryAction?.description || "Confirm canvas change",
                args: primaryAction?.args,
                details: {
                  description: primaryAction?.description,
                  addedNodes:
                    (primaryAction?.args?.nodes as any[]) || undefined,
                  cleared: primaryAction?.name === "clear_workflow",
                  count:
                    (primaryAction?.args?.nodesCount as number) || undefined,
                },
              };

              const hitlMessage: WorkflowChatMessage = {
                id: interruptMessageId,
                workflowId,
                threadId,
                role: "assistant",
                content:
                  "Please confirm this change before it is applied to your canvas.",
                createdAt: new Date().toISOString(),
                hitl: {
                  status: true,
                  resolved: false,
                  action: hitlAction,
                },
              };

              await workflowChatStorage.saveMessages(workflowId, threadId, [
                hitlMessage,
              ]);

              yield {
                event: "interrupt",
                data: {
                  threadId,
                  messageId: interruptMessageId,
                  action: hitlAction,
                },
              };
            }
            continue;
          }

          const updates = payload as Record<string, unknown>;
          if (
            updates?.toolsNode &&
            toolsNodeIncludesMutation(updates.toolsNode)
          ) {
            // Coalesce: one canvas sync at the end of the turn, not per tool.
            workflowWasUpdated = true;
          }
          continue;
        }
      }

      // Fallback for interrupt envelopes that aren't [mode, payload] tuples.
      const rawInterrupt = findInterrupt(chunk);
      if (rawInterrupt !== undefined && !interruptMessageId) {
        const interruptDetails = describeInterrupt(rawInterrupt);
        interruptMessageId = createId();
        const primaryAction = interruptDetails.actionRequests[0];
        const hitlAction: WorkflowHitlAction = {
          id: interruptMessageId,
          interruptId: interruptDetails.interruptId,
          toolName: primaryAction?.name || "workflow_action",
          toolDescription:
            primaryAction?.description ||
            "This change needs your confirmation.",
          summary: primaryAction?.description || "Confirm canvas change",
          args: primaryAction?.args,
          details: {
            description: primaryAction?.description,
            addedNodes: (primaryAction?.args?.nodes as any[]) || undefined,
            cleared: primaryAction?.name === "clear_workflow",
            count: (primaryAction?.args?.nodesCount as number) || undefined,
          },
        };
        await workflowChatStorage.saveMessages(workflowId, threadId, [
          {
            id: interruptMessageId,
            workflowId,
            threadId,
            role: "assistant",
            content:
              "Please confirm this change before it is applied to your canvas.",
            createdAt: new Date().toISOString(),
            hitl: { status: true, resolved: false, action: hitlAction },
          },
        ]);
        yield {
          event: "interrupt",
          data: {
            threadId,
            messageId: interruptMessageId,
            action: hitlAction,
          },
        };
      }
    }

    if (workflowWasUpdated) {
      yield {
        event: "workflow_updated",
        data: { workflowId },
      };
    }

    if (!interruptMessageId && assistantContent) {
      // Save AI completion to local storage
      const aiMessage: WorkflowChatMessage = {
        id: createId(),
        workflowId,
        threadId,
        role: "assistant",
        content: assistantContent,
        thinking: assistantThinking || undefined,
        createdAt: new Date().toISOString(),
      };
      await workflowChatStorage.saveMessages(workflowId, threadId, [aiMessage]);
    }

    yield {
      event: "done",
      data: {
        threadId,
        interrupted: Boolean(interruptMessageId),
        workflowUpdated: workflowWasUpdated,
      },
    };
  } catch (error: unknown) {
    const errorText = error instanceof Error ? error.message : String(error);
    yield {
      event: "error",
      data: { error: errorText },
    };
  }
}


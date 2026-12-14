import { NodeType } from "@/generated/prisma";

export type SubNodeKind = "model" | "memory" | "tool";

/** Node types that only exist to be connected into an AI Agent. They never run on their own. */
export const SUB_NODE_KINDS = {
  [NodeType.LM_OPENAI]: "model",
  [NodeType.LM_ANTHROPIC]: "model",
  [NodeType.LM_GEMINI]: "model",
  [NodeType.LM_DEEPSEEK]: "model",
  [NodeType.LM_GROQ]: "model",
  [NodeType.LM_MISTRAL]: "model",
  [NodeType.LM_XAI]: "model",
  [NodeType.LM_OPENROUTER]: "model",
  [NodeType.LM_OLLAMA]: "model",
  [NodeType.MEMORY_CONVERSATION]: "memory",
  [NodeType.TOOL_KNOWLEDGE]: "tool",
  [NodeType.TOOL_HTTP]: "tool",
  [NodeType.TOOL_CALCULATOR]: "tool",
  [NodeType.TOOL_NODE]: "tool",
} as const satisfies Partial<Record<NodeType, SubNodeKind>>;

export const isSubNodeType = (type?: string | null): boolean =>
  !!type && type in SUB_NODE_KINDS;
export const subNodeKind = (type?: string | null): SubNodeKind | undefined =>
  type
    ? (SUB_NODE_KINDS as Partial<Record<string, SubNodeKind>>)[type]
    : undefined;

export type SubNodeType = keyof typeof SUB_NODE_KINDS;

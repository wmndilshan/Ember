import "server-only";
import type { LanguageModel, Tool } from "ai";
import type { WorkflowGraph } from "../../_shared/ai-graph";
import type { Helpers, WorkflowContext } from "../../_shared/executor";
import type { NodeData } from "../../types";
import type { MemoryMessage } from "../memory";

export type BuildContext = Helpers & {
  data: NodeData;
  nodeId: string;
  userId: string;
  workflowId: string;
  context: WorkflowContext;
  graph: WorkflowGraph;
};

export type ModelRuntime = {
  model: LanguageModel;
  label: string;
  temperature?: number;
  maxOutputTokens?: number;
};

export type MemoryRuntime = {
  sessionId: string;
  load: () => Promise<MemoryMessage[]>;
  save: (messages: MemoryMessage[]) => Promise<void>;
};

export type ToolRuntime = { name: string; tool: Tool };

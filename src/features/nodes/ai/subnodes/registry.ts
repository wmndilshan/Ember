import "server-only";
import { NodeType } from "@/generated/prisma";
import { buildMemory } from "../memory/builder";
import { modelBuilders } from "../models/builder";
import { buildCalculator } from "../tools/calculator/builder";
import { buildHttpTool } from "../tools/http/builder";
import { buildKnowledgeTool } from "../tools/knowledge/builder";
import { buildNodeTool } from "../tools/node/builder";
import type {
  BuildContext,
  MemoryRuntime,
  ModelRuntime,
  ToolRuntime,
} from "./types";

export const buildModelRuntime = (
  type: string,
  ctx: BuildContext,
): Promise<ModelRuntime> => {
  const builder = (
    modelBuilders as Record<string, (c: BuildContext) => Promise<ModelRuntime>>
  )[type];
  if (!builder) throw new Error(`${type} is not a chat model`);
  return builder(ctx);
};

export const buildMemoryRuntime = (
  type: string,
  ctx: BuildContext,
): Promise<MemoryRuntime> => {
  if (type !== NodeType.MEMORY_CONVERSATION)
    throw new Error(`${type} is not a memory node`);
  return buildMemory(ctx);
};

const toolBuilders: Record<
  string,
  (ctx: BuildContext) => Promise<ToolRuntime>
> = {
  [NodeType.TOOL_KNOWLEDGE]: buildKnowledgeTool,
  [NodeType.TOOL_HTTP]: buildHttpTool,
  [NodeType.TOOL_CALCULATOR]: buildCalculator,
  [NodeType.TOOL_NODE]: buildNodeTool,
};

export const buildToolRuntime = (
  type: string,
  ctx: BuildContext,
): Promise<ToolRuntime> => {
  const builder = toolBuilders[type];
  if (!builder) throw new Error(`${type} is not a tool`);
  return builder(ctx);
};

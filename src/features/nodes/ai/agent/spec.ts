import { BotIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.AI_AGENT,
  group: "AI",
  kind: "action",
  label: "AI Agent",
  description: "An agent that can use tools, memory and your knowledge",
  icon: BotIcon,
  defaultVariable: "agent",
  inputs: [
    { id: "ai_model", label: "Model", required: true },
    { id: "ai_memory", label: "Memory" },
    { id: "ai_tool", label: "Tools", multiple: true },
  ],
  fields: [
    variableNameField("agent"),
    {
      name: "prompt",
      label: "Prompt",
      type: "textarea",
      rows: 4,
      required: true,
      defaultValue: "{{chat.text}}",
      placeholder: "{{chat.text}}",
      description: "What the agent should respond to. Supports {{variables}}.",
    },
    {
      name: "systemMessage",
      label: "System message",
      type: "textarea",
      rows: 5,
      defaultValue:
        "You are a helpful assistant. Use the available tools when they help you answer accurately.",
      description: "Defines the agent's role, tone and rules.",
    },
    {
      name: "maxIterations",
      label: "Maximum tool steps",
      type: "number",
      defaultValue: "8",
      description:
        "Stops the agent after this many model calls, which also caps cost.",
    },
    {
      name: "returnSteps",
      label: "Include intermediate steps in the output",
      type: "boolean",
      defaultValue: "true",
    },
  ],
  summary: (d) => (d.prompt ? String(d.prompt).slice(0, 50) : undefined),
  help: [
    "Connect a Chat Model from Agent parts (e.g. DeepSeek Chat Model, OpenAI Chat Model) to the Model input below — not a standalone DeepSeek/OpenAI text action.",
    "Optionally connect Conversation Memory and any number of tools.",
    "In a chat workflow, use the Chat trigger so each conversation keeps its own memory.",
  ],
  variables: [
    { expr: "{{agent.text}}", description: "The agent's final answer" },
    {
      expr: "{{json agent.steps}}",
      description: "Each step, with the tools called and their results",
    },
    {
      expr: "{{agent.sessionId}}",
      description: "Conversation session id (when memory is connected)",
    },
    { expr: "{{agent.usage.totalTokens}}", description: "Tokens used" },
  ],
};

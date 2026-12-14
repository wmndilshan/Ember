import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { nodeSpecs } from "@/features/nodes/registry/specs";

export const getAvailableNodeTypesTool = tool(
  async ({ category }) => {
    let list = nodeSpecs;
    if (category) {
      list = nodeSpecs.filter(
        (s) => s.group.toLowerCase() === category.toLowerCase(),
      );
    }

    const summary = list.map((spec) => ({
      type: spec.type,
      label: spec.label,
      group: spec.group,
      kind: spec.kind,
      description: spec.description,
      inputs: spec.inputs?.map((i) => ({ id: i.id, label: i.label })),
      outputs: typeof spec.outputs === "function"
        ? (spec.outputs({}) || []).map((o: { id: string; label?: string }) => ({ id: o.id, label: o.label }))
        : [{ id: "source-1", label: "Output" }],
      fields: spec.fields?.map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        required: f.required,
        defaultValue: f.defaultValue,
        options: f.options?.map((o) => o.value),
      })),
    }));

    return JSON.stringify({
      totalCount: summary.length,
      nodeTypes: summary,
    });
  },
  {
    name: "get_available_node_types",
    description:
      "Get a list of all available node types that can be placed in a workflow, including Triggers, AI models, AI agents, Flow controls, and Apps.",
    schema: z.object({
      category: z
        .enum(["Triggers", "Flow", "Data", "AI", "Agent parts", "Apps"])
        .optional()
        .describe("Optional category filter"),
    }),
  },
);


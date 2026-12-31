import { WorkflowIcon } from "lucide-react";
import { NodeType } from "@/generated/prisma";
import { type NodeSpec, variableNameField } from "../../types";

export const spec: NodeSpec = {
  type: NodeType.EXECUTE_WORKFLOW,
  group: "Flow",
  kind: "action",
  label: "Execute Workflow",
  description: "Run another one of your workflows and use its output",
  icon: WorkflowIcon,
  defaultVariable: "subWorkflow",
  fields: [
    variableNameField("subWorkflow"),
    {
      name: "workflowId",
      label: "Workflow ID",
      type: "text",
      required: true,
      placeholder: "clx…",
      description: "Open the other workflow and copy the id from its URL.",
    },
    {
      name: "input",
      label: "Input data (JSON)",
      type: "json",
      rows: 5,
      placeholder: '{ "userId": "{{webhook.body.id}}" }',
      description:
        "Becomes the starting context of the sub-workflow, so its nodes can read it as {{input}}.",
    },
    {
      name: "waitForResult",
      label: "Wait for the result",
      type: "boolean",
      defaultValue: "true",
      description:
        "On when the run should continue with the sub-workflow's output. Requires EXECUTION_MODE=inline.",
    },
  ],
  summary: (d) =>
    typeof d.workflowId === "string" && d.workflowId
      ? `workflow ${d.workflowId.slice(0, 8)}…`
      : undefined,
  variables: [
    {
      expr: "{{subWorkflow.executionId}}",
      description: "Execution id of the sub-run",
    },
    {
      expr: "{{subWorkflow.output}}",
      description: "Final context of the sub-workflow",
    },
    {
      expr: "{{subWorkflow.status}}",
      description: "success, failed or started",
    },
  ],
};

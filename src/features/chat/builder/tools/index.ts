export * from "./workflow-context";
export * from "./get-workflow.tool";
export * from "./get-available-nodes.tool";
export * from "./add-node.tool";
export * from "./connect-nodes.tool";
export * from "./update-node.tool";
export * from "./delete-node.tool";
export * from "./clear-workflow.tool";
export * from "./generate-workflow.tool";
export * from "./validate-workflow.tool";

import { getWorkflowTool } from "./get-workflow.tool";
import { getAvailableNodeTypesTool } from "./get-available-nodes.tool";
import { addNodeTool } from "./add-node.tool";
import { connectNodesTool } from "./connect-nodes.tool";
import { updateNodeTool } from "./update-node.tool";
import { deleteNodeTool } from "./delete-node.tool";
import { clearWorkflowTool } from "./clear-workflow.tool";
import { generateWorkflowTool } from "./generate-workflow.tool";
import { validateWorkflowTool } from "./validate-workflow.tool";

export const allWorkflowTools = [
  getWorkflowTool,
  getAvailableNodeTypesTool,
  addNodeTool,
  connectNodesTool,
  updateNodeTool,
  deleteNodeTool,
  clearWorkflowTool,
  generateWorkflowTool,
  validateWorkflowTool,
];


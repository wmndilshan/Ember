/** Tools that persist canvas changes and should trigger a client canvas refresh. */
export const MUTATING_WORKFLOW_TOOLS = new Set([
  "generate_full_workflow",
  "add_node",
  "update_node_config",
  "delete_node",
  "connect_nodes",
  "clear_workflow",
]);

/**
 * Returns true when a toolsNode state update includes at least one mutating tool result.
 * LangGraph `updates` payloads look like `{ toolsNode: { messages: ToolMessage[] } }`.
 */
export function toolsNodeIncludesMutation(toolsNodeUpdate: unknown): boolean {
  if (!toolsNodeUpdate || typeof toolsNodeUpdate !== "object") return false;
  const messages = (toolsNodeUpdate as { messages?: unknown }).messages;
  if (!Array.isArray(messages)) return false;

  return messages.some((msg) => {
    if (!msg || typeof msg !== "object") return false;
    const name =
      (msg as { name?: unknown }).name ??
      (msg as { kwargs?: { name?: unknown } }).kwargs?.name;
    return typeof name === "string" && MUTATING_WORKFLOW_TOOLS.has(name);
  });
}

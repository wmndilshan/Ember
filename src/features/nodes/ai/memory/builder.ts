import "server-only";
import { appendMessages, loadHistory } from "../memory";
import type { BuildContext, MemoryRuntime } from "../subnodes/types";

export const buildMemory = async (
  ctx: BuildContext,
): Promise<MemoryRuntime> => {
  const data = ctx.data as { sessionId?: string; windowSize?: string | number };
  const sessionId =
    ctx.render(data.sessionId || "{{chat.sessionId}}").trim() || "default";
  const windowSize = Math.max(1, Math.min(Number(data.windowSize) || 10, 50));
  return {
    sessionId,
    load: () => loadHistory(ctx.userId, ctx.workflowId, sessionId, windowSize),
    save: (messages) =>
      appendMessages(ctx.userId, ctx.workflowId, sessionId, messages),
  };
};

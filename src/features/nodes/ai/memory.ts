import "server-only";
import prisma from "@/lib/db";

export type MemoryMessage = { role: "user" | "assistant"; content: string };

const MAX_WINDOW = 50;

/** Most recent messages of a session, oldest first. Scoped to the user and workflow. */
export async function loadHistory(
  userId: string,
  workflowId: string,
  sessionId: string,
  limit: number,
): Promise<MemoryMessage[]> {
  const rows = await prisma.chatMessage.findMany({
    where: { userId, workflowId, sessionId },
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(limit, MAX_WINDOW)),
    select: { role: true, content: true },
  });
  return rows.reverse().map((r) => ({
    role: r.role === "assistant" ? "assistant" : "user",
    content: r.content,
  }));
}

// Message order is defined by createdAt, so timestamps must never repeat, even for saves in the same millisecond.
let lastStamp = 0;

export async function appendMessages(
  userId: string,
  workflowId: string,
  sessionId: string,
  messages: MemoryMessage[],
) {
  if (!messages.length) return;
  const base = Math.max(Date.now(), lastStamp + 1);
  lastStamp = base + messages.length - 1;
  await prisma.chatMessage.createMany({
    // Distinct timestamps keep the user/assistant order stable even when written together.
    data: messages.map((m, i) => ({
      userId,
      workflowId,
      sessionId,
      role: m.role,
      content: m.content,
      createdAt: new Date(base + i),
    })),
  });
}

export async function clearSession(
  userId: string,
  workflowId: string,
  sessionId: string,
) {
  const { count } = await prisma.chatMessage.deleteMany({
    where: { userId, workflowId, sessionId },
  });
  return count;
}

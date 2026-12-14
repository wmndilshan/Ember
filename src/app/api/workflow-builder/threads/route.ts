import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { workflowChatStorage } from "@/features/chat/builder";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const workflowId = searchParams.get("workflowId");
  const threadId = searchParams.get("threadId");

  if (!workflowId) {
    return NextResponse.json({ error: "workflowId is required" }, { status: 400 });
  }

  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId: session.user.id },
  });
  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  }

  if (threadId) {
    const messages = await workflowChatStorage.getHistory(workflowId, threadId);
    return NextResponse.json({ messages });
  }

  const threads = await workflowChatStorage.listThreads(workflowId);
  return NextResponse.json({ threads });
}

export async function DELETE(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const workflowId = searchParams.get("workflowId");
  const threadId = searchParams.get("threadId");

  if (!workflowId || !threadId) {
    return NextResponse.json(
      { error: "workflowId and threadId are required" },
      { status: 400 },
    );
  }

  const workflow = await prisma.workflow.findFirst({
    where: { id: workflowId, userId: session.user.id },
  });
  if (!workflow) {
    return NextResponse.json({ error: "Workflow not found" }, { status: 404 });
  }

  await workflowChatStorage.deleteThread(workflowId, threadId);
  return NextResponse.json({ success: true });
}


import { headers } from "next/headers";
import { after, NextResponse } from "next/server";
import {
  createDocument,
  processDocument,
} from "@/features/knowledge/server/ingest";
import {
  extractText,
  MAX_UPLOAD_BYTES,
} from "@/features/knowledge/server/parse";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export const maxDuration = 300;

/** Upload one or more files into a knowledge base. Indexing continues in the background. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const kb = await prisma.knowledgeBase.findFirst({
    where: { id, userId: session.user.id },
  });
  if (!kb)
    return NextResponse.json(
      { error: "Knowledge base not found" },
      { status: 404 },
    );

  const form = await request.formData().catch(() => null);
  const files = (form?.getAll("files") ?? []).filter(
    (f): f is File => f instanceof File,
  );
  if (!files.length)
    return NextResponse.json(
      { error: "Choose at least one file" },
      { status: 400 },
    );
  if (files.length > 20)
    return NextResponse.json(
      { error: "Upload at most 20 files at a time" },
      { status: 400 },
    );

  const results: { name: string; id?: string; error?: string }[] = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES) {
      results.push({
        name: file.name,
        error: `Larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`,
      });
      continue;
    }
    const doc = await createDocument({
      userId: session.user.id,
      knowledgeBaseId: kb.id,
      name: file.name,
      sourceType: "file",
      bytes: file.size,
    });
    try {
      const text = await extractText(
        file.name,
        new Uint8Array(await file.arrayBuffer()),
      );
      after(() =>
        processDocument(doc.id, {
          userId: session.user.id,
          knowledgeBaseId: kb.id,
          text,
        }),
      );
      results.push({ name: file.name, id: doc.id });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The file could not be read";
      await prisma.knowledgeDocument.update({
        where: { id: doc.id },
        data: { status: "FAILED", error: message },
      });
      results.push({ name: file.name, id: doc.id, error: message });
    }
  }
  return NextResponse.json({ results });
}

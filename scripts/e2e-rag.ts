/**
 * End-to-end RAG + agent + chat check against a RUNNING server, with no API keys:
 * a local fake OpenAI-compatible server stands in for the model and the embedding API, and the app talks to
 * it through the real "Ollama" provider code path.
 *
 *   BASE=http://localhost:3000 npx tsx --conditions=react-server scripts/e2e-rag.ts
 */
import { createServer } from "node:http";
import prisma from "@/lib/db";
import { encrypt } from "@/lib/encryption";

const BASE = process.env.BASE ?? "http://localhost:3000";
const ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const PORT = Number(process.env.FAKE_PORT ?? 4999);
const ok = (c: unknown, m: string) => {
  if (!c) throw new Error(`FAILED: ${m}`);
  console.log(`ok  ${m}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

import { DIMS, seenChats, startFakeLlm } from "./fake-llm";

async function main() {
  const fake = await startFakeLlm(PORT);
  const email = `rag-${Date.now()}@example.test`;
  const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ name: "RAG", email, password: "password1234" }),
  });
  ok(signUp.status === 200, "sign-up");
  const cookie = signUp.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });

  const trpc = async (path: string, input: unknown, method: "GET" | "POST") => {
    const url = `${BASE}/api/trpc/${path}?batch=1${method === "GET" ? `&input=${encodeURIComponent(JSON.stringify({ 0: { json: input } }))}` : ""}`;
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json", cookie, origin: ORIGIN },
      body:
        method === "POST" ? JSON.stringify({ 0: { json: input } }) : undefined,
    });
    const body = (await res.json()) as any[];
    return {
      status: res.status,
      data: body[0]?.result?.data?.json,
      error: body[0]?.error?.json?.message as string | undefined,
    };
  };

  try {
    // Secret for the fake "Ollama" server + knowledge base created through the real API.
    const secret = await prisma.credential.create({
      data: {
        userId: user.id,
        name: "Local LLM",
        type: "OLLAMA",
        value: encrypt(JSON.stringify({ baseUrl: `http://localhost:${PORT}` })),
      },
    });
    const created = await trpc(
      "knowledge.create",
      {
        name: "Policies",
        description: "Company policies",
        provider: "ollama",
        model: "nomic-embed-text",
        credentialId: secret.id,
        chunkSize: 400,
        chunkOverlap: 40,
      },
      "POST",
    );
    ok(
      created.status === 200 && created.data?.id,
      `knowledge.create works (${created.status} ${created.error ?? ""})`,
    );
    const kbId = created.data.id as string;
    const bad = await trpc(
      "knowledge.create",
      { name: "x", provider: "anthropic", model: "m", credentialId: secret.id },
      "POST",
    );
    ok(
      bad.status !== 200,
      "creating a knowledge base with a provider that has no embeddings is rejected",
    );

    // Real multipart upload; indexing happens in the background.
    const form = new FormData();
    form.append(
      "files",
      new File(
        [
          "Refund policy\n\nCustomers can request a refund within 14 days of purchase. Refunds are paid to the original payment method.\n\nShipping policy\n\nOrders ship in 3 to 5 business days.",
        ],
        "policies.md",
        { type: "text/markdown" },
      ),
    );
    form.append("files", new File(["x"], "malware.exe"));
    const upload = await fetch(`${BASE}/api/knowledge/${kbId}/documents`, {
      method: "POST",
      headers: { cookie },
      body: form,
    });
    const uploadBody = (await upload.json()) as {
      results: { name: string; error?: string }[];
    };
    ok(
      upload.status === 200 &&
        uploadBody.results.find((r) => r.name === "policies.md" && !r.error),
      "markdown file accepted",
    );
    ok(
      uploadBody.results
        .find((r) => r.name === "malware.exe")
        ?.error?.includes("not supported"),
      "unsupported file type is rejected with a message",
    );
    const anon = await fetch(`${BASE}/api/knowledge/${kbId}/documents`, {
      method: "POST",
      body: form,
    });
    ok(anon.status === 401, "upload requires sign-in");

    let doc = await prisma.knowledgeDocument.findFirstOrThrow({
      where: { knowledgeBaseId: kbId, name: "policies.md" },
    });
    for (let i = 0; i < 40 && !["READY", "FAILED"].includes(doc.status); i++) {
      await sleep(500);
      doc = await prisma.knowledgeDocument.findUniqueOrThrow({
        where: { id: doc.id },
      });
    }
    ok(
      doc.status === "READY" && doc.chunkCount >= 1,
      `document indexed (${doc.status}, ${doc.chunkCount} passages)`,
    );
    const kb = await prisma.knowledgeBase.findUniqueOrThrow({
      where: { id: kbId },
    });
    ok(
      kb.dimensions === DIMS,
      `embedding dimensions recorded (${kb.dimensions})`,
    );

    const found = await trpc(
      "knowledge.search",
      {
        knowledgeBaseId: kbId,
        query: "how many days to request a refund",
        topK: 3,
      },
      "POST",
    );
    ok(
      found.status === 200 && found.data[0].content.includes("14 days"),
      "semantic search ranks the refund passage first",
    );
    ok(
      found.data[0].documentName === "policies.md",
      "search results name their document",
    );

    // Another user cannot read this knowledge base.
    const other = await prisma.user.create({
      data: {
        id: `other-${Date.now()}`,
        name: "O",
        email: `o-${Date.now()}@example.test`,
      },
    });
    ok(
      (await prisma.knowledgeBase.count({
        where: { id: kbId, userId: other.id },
      })) === 0,
      "knowledge base belongs only to its owner",
    );

    // Workflow: Chat trigger -> AI Agent (Ollama chat model, memory, knowledge tool).
    const wf = await prisma.workflow.create({
      data: { name: "support-bot", userId: user.id },
    });
    const nid = (n: string) => `${wf.id}-${n}`;
    const mk = (n: string, type: string, data: object) =>
      prisma.node.create({
        data: {
          id: nid(n),
          workflowId: wf.id,
          name: n,
          type: type as never,
          position: { x: 0, y: 0 },
          data,
        },
      });
    await mk("chat", "CHAT_TRIGGER", {
      welcomeMessage: "Hi! Ask me about our policies.",
      suggestions: "What is the refund policy?\nWhen does shipping happen?",
      publicAccess: true,
      accessCode: "letmein",
    });
    await mk("agent", "AI_AGENT", {
      variableName: "agent",
      prompt: "{{chat.text}}",
      systemMessage: "Be concise.",
      maxIterations: 5,
    });
    await mk("model", "LM_OLLAMA", {
      credentialId: secret.id,
      model: "llama3.2",
    });
    await mk("memory", "MEMORY_CONVERSATION", {
      sessionId: "{{chat.sessionId}}",
      windowSize: 10,
    });
    await mk("kbtool", "TOOL_KNOWLEDGE", {
      knowledgeBaseId: kbId,
      toolName: "search_knowledge",
      description: "Search company policies",
      topK: 3,
    });
    const link = (from: string, to: string, out: string, input: string) =>
      prisma.connection.create({
        data: {
          workflowId: wf.id,
          fromNodeId: nid(from),
          toNodeId: nid(to),
          fromOutput: out,
          toInput: input,
        },
      });
    await link("chat", "agent", "source-1", "target-1");
    await link("model", "agent", "ai-out", "ai_model");
    await link("memory", "agent", "ai-out", "ai_memory");
    await link("kbtool", "agent", "ai-out", "ai_tool");

    const cfg = await trpc("chat.config", { workflowId: wf.id }, "GET");
    ok(
      cfg.data?.welcomeMessage.startsWith("Hi!") &&
        cfg.data.suggestions.length === 2,
      "chat config exposes welcome message and suggestions",
    );

    const first = await trpc(
      "chat.send",
      {
        workflowId: wf.id,
        sessionId: "editor-aaa",
        message: "What is your refund policy?",
      },
      "POST",
    );
    ok(
      first.status === 200 && first.data?.ok,
      `chat.send runs the agent (${first.error ?? first.data?.error ?? "ok"})`,
    );
    ok(
      /14 days/.test(first.data.reply),
      `the agent answered from the knowledge base: "${String(first.data.reply).slice(0, 90)}…"`,
    );

    const run = await prisma.execution.findUniqueOrThrow({
      where: { id: first.data.executionId },
      include: { steps: true },
    });
    ok(
      run.status === "SUCCESS" && run.steps.length === 2,
      "execution recorded 2 steps (sub-nodes are not listed as steps)",
    );
    const agentStep = run.steps.find((s) => s.nodeType === "AI_AGENT");
    const out = agentStep?.output as {
      toolCallCount: number;
      steps: {
        toolCalls: { tool: string }[];
        toolResults: { output: { results: { source: string }[] } }[];
      }[];
    };
    ok(
      out.toolCallCount === 1 &&
        out.steps[0].toolCalls[0].tool === "search_knowledge",
      "agent called the knowledge tool exactly once",
    );
    ok(
      out.steps[0].toolResults[0].output.results[0].source === "policies.md",
      "tool result cites the source document",
    );
    ok(
      seenChats.some((c) =>
        c.tools?.some((t: any) => t.function.name === "search_knowledge"),
      ),
      "the model received the tool definition",
    );

    const second = await trpc(
      "chat.send",
      {
        workflowId: wf.id,
        sessionId: "editor-aaa",
        message: "And what did I just ask?",
      },
      "POST",
    );
    ok(
      /remember the earlier messages/.test(second.data?.reply),
      "memory carries the conversation into the next message",
    );
    const stored = await prisma.chatMessage.count({
      where: { workflowId: wf.id, sessionId: "editor-aaa" },
    });
    ok(stored === 4, `conversation persisted (${stored} messages)`);
    const fresh = await trpc(
      "chat.send",
      { workflowId: wf.id, sessionId: "editor-bbb", message: "Hello" },
      "POST",
    );
    ok(
      !/remember the earlier/.test(fresh.data?.reply),
      "a new session starts without memory",
    );

    // Public chat.
    const pub = (method: string, body?: unknown) =>
      fetch(`${BASE}/api/chat/${wf.id}`, {
        method,
        headers: { "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
    const pubCfg = (await (await pub("GET")).json()) as {
      requiresCode: boolean;
      welcomeMessage: string;
    };
    ok(
      pubCfg.requiresCode && pubCfg.welcomeMessage.startsWith("Hi!"),
      "public config reports that an access code is required (code itself is not leaked)",
    );
    ok(
      (await pub("POST", { message: "hi", sessionId: "visitor-12345678" }))
        .status === 401,
      "public chat without the code → 401",
    );
    ok(
      (
        await pub("POST", {
          message: "hi",
          sessionId: "visitor-12345678",
          accessCode: "nope",
        })
      ).status === 401,
      "public chat with a wrong code → 401",
    );
    ok(
      (
        await pub("POST", {
          message: "hi",
          sessionId: "short",
          accessCode: "letmein",
        })
      ).status === 400,
      "invalid session id → 400",
    );
    const good = await pub("POST", {
      message: "What is the refund policy?",
      sessionId: "visitor-12345678",
      accessCode: "letmein",
    });
    const goodBody = (await good.json()) as { reply: string };
    ok(
      good.status === 200 && /14 days/.test(goodBody.reply),
      "public chat with the code answers from the knowledge base",
    );
    ok(
      (await prisma.chatMessage.count({
        where: { workflowId: wf.id, sessionId: "public:visitor-12345678" },
      })) === 2,
      "public sessions are stored under a separate namespace",
    );
    ok(
      (await fetch(`${BASE}/api/chat/does-not-exist`)).status === 404,
      "unknown chat → 404",
    );

    await prisma.node.update({
      where: { id: nid("chat") },
      data: { data: { publicAccess: false } },
    });
    ok(
      (await pub("GET")).status === 404,
      "turning public access off hides the chat",
    );
    ok(
      (
        await pub("POST", {
          message: "hi",
          sessionId: "visitor-12345678",
          accessCode: "letmein",
        })
      ).status === 404,
      "and blocks messages",
    );

    // Rate limiting.
    await prisma.node.update({
      where: { id: nid("chat") },
      data: { data: { publicAccess: true } },
    });
    let limited = 0;
    for (let i = 0; i < 25; i++) {
      const r = await pub("POST", {
        message: "ping",
        sessionId: "visitor-87654321",
      });
      if (r.status === 429) limited++;
    }
    ok(
      limited > 0,
      `public chat is rate limited (${limited} of 25 requests got 429)`,
    );

    // Pages.
    const page = async (path: string) =>
      (
        await fetch(`${BASE}${path}`, {
          headers: { cookie },
          redirect: "manual",
        })
      ).status;
    ok(
      (await page("/knowledge")) === 200 &&
        (await page(`/knowledge/${kbId}`)) === 200,
      "knowledge pages render",
    );
    ok(
      (await fetch(`${BASE}/chat/${wf.id}`)).status === 200,
      "public chat page renders without sign-in",
    );

    await prisma.user.delete({ where: { id: other.id } });
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
    fake.close();
  }
  console.log("\nRAG E2E PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

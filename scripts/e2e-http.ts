/**
 * Drives a RUNNING dev server over HTTP: sign-up, pages, webhook runs, the Execute API.
 *   npm run dev            (in another terminal)
 *   BASE=http://localhost:3000 npx tsx --conditions=react-server scripts/e2e-http.ts
 * Uses a throwaway account and removes it at the end.
 */
import prisma from "@/lib/db";

const BASE = process.env.BASE ?? "http://localhost:3000";
const ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`ok  ${message}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForExecution(id: string, timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const row = await prisma.execution.findUnique({
      where: { id },
      include: { steps: true },
    });
    if (row && row.status !== "RUNNING") return row;
    await sleep(300);
  }
  throw new Error(`execution ${id} did not finish`);
}

async function main() {
  const email = `e2e-${Date.now()}@example.test`;
  const signUp = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ name: "E2E", email, password: "password1234" }),
  });
  assert(signUp.status === 200, `sign-up works (${signUp.status})`);
  const cookie = signUp.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  assert(cookie.includes("session_token"), "session cookie issued");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });

  try {
    const page = async (path: string) =>
      (
        await fetch(`${BASE}${path}`, {
          headers: { cookie },
          redirect: "manual",
        })
      ).status;
    for (const path of [
      "/workflows",
      "/executions",
      "/credentials",
      "/credentials/new",
      "/settings",
    ]) {
      assert((await page(path)) === 200, `GET ${path} → 200 when signed in`);
    }
    assert(
      [302, 307].includes(
        (await fetch(`${BASE}/settings`, { redirect: "manual" })).status,
      ),
      "settings redirects when signed out",
    );

    // 1) Webhook-triggered workflow that answers with the last node's output.
    const wf = await prisma.workflow.create({
      data: { name: "e2e-webhook", userId: user.id },
    });
    const secret = await prisma.credential.create({
      data: {
        name: "WH",
        type: "SECRET",
        userId: user.id,
        value: (await import("@/lib/encryption")).encrypt("s3cret"),
      },
    });
    await prisma.node.createMany({
      data: [
        {
          id: `${wf.id}-w`,
          workflowId: wf.id,
          name: "w",
          type: "WEBHOOK_TRIGGER",
          position: { x: 0, y: 0 },
          data: {
            httpMethod: "POST",
            authType: "header",
            credentialId: secret.id,
            responseMode: "lastNode",
            responseCode: "201",
          },
        },
        {
          id: `${wf.id}-s`,
          workflowId: wf.id,
          name: "s",
          type: "SET",
          position: { x: 0, y: 0 },
          data: {
            variableName: "out",
            fields: [{ key: "greeting", value: "hello {{webhook.body.name}}" }],
          },
        },
      ],
    });
    await prisma.connection.create({
      data: {
        workflowId: wf.id,
        fromNodeId: `${wf.id}-w`,
        toNodeId: `${wf.id}-s`,
        fromOutput: "source-1",
        toInput: "target-1",
      },
    });
    const hook = `${BASE}/api/webhooks/generic?workflowId=${wf.id}`;
    const post = (
      headers: Record<string, string>,
      body: unknown,
      method = "POST",
    ) =>
      fetch(hook, {
        method,
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      });

    assert(
      (await post({}, {})).status === 401,
      "webhook without the secret → 401",
    );
    assert(
      (await post({ "x-webhook-secret": "wrong" }, {})).status === 401,
      "webhook with a wrong secret → 401",
    );
    assert(
      (await fetch(hook, { headers: { "x-webhook-secret": "s3cret" } }))
        .status === 405,
      "webhook restricted to POST rejects GET → 405",
    );
    const ok = await post({ "x-webhook-secret": "s3cret" }, { name: "Ada" });
    assert(
      ok.status === 201,
      `webhook with the secret → configured 201 (${ok.status})`,
    );
    assert(
      JSON.stringify(await ok.json()).includes("hello Ada"),
      "webhook responded with the last node's output",
    );
    const run = await prisma.execution.findFirstOrThrow({
      where: { workflowId: wf.id },
      include: { steps: true },
    });
    assert(
      run.status === "SUCCESS" &&
        run.mode === "webhook" &&
        run.steps.length === 2,
      "webhook run recorded with 2 steps",
    );
    assert(
      (
        await fetch(`${BASE}/api/webhooks/generic?workflowId=nope`, {
          method: "POST",
        })
      ).status === 404,
      "unknown workflow → 404",
    );

    // 2) Execute button API (tRPC) against the saved graph, from the Manual trigger's test payload.
    const manual = await prisma.workflow.create({
      data: { name: "e2e-manual", userId: user.id },
    });
    await prisma.node.createMany({
      data: [
        {
          id: `${manual.id}-t`,
          workflowId: manual.id,
          name: "t",
          type: "MANUAL_TRIGGER",
          position: { x: 0, y: 0 },
          data: { testData: '{"who":"World"}' },
        },
        {
          id: `${manual.id}-s`,
          workflowId: manual.id,
          name: "s",
          type: "SET",
          position: { x: 0, y: 0 },
          data: {
            variableName: "msg",
            fields: [{ key: "text", value: "hi {{who}}" }],
          },
        },
      ],
    });
    await prisma.connection.create({
      data: {
        workflowId: manual.id,
        fromNodeId: `${manual.id}-t`,
        toNodeId: `${manual.id}-s`,
        fromOutput: "source-1",
        toInput: "target-1",
      },
    });
    const exec = await fetch(`${BASE}/api/trpc/workflows.execute?batch=1`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, origin: ORIGIN },
      body: JSON.stringify({ 0: { json: { id: manual.id } } }),
    });
    const execBody = (await exec.json()) as {
      result?: { data: { json: { executionId: string } } };
    }[];
    const executionId = execBody[0]?.result?.data.json.executionId;
    assert(
      exec.status === 200 && executionId,
      `workflows.execute returns an executionId (${exec.status})`,
    );
    const finished = await waitForExecution(executionId as string);
    assert(
      finished.status === "SUCCESS" &&
        (finished.output as { msg?: { text?: string } })?.msg?.text ===
          "hi World",
      "execute ran with the Manual trigger's test payload",
    );

    assert(
      (await page(`/workflows/${manual.id}`)) === 200,
      "editor page renders for the workflow",
    );
    assert(
      (await page(`/executions/${executionId}`)) === 200,
      "execution detail page renders",
    );

    // 3) Live polling endpoint the editor uses.
    const live = await fetch(
      `${BASE}/api/trpc/executions.live?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json: { id: executionId } } }))}`,
      { headers: { cookie } },
    );
    const liveBody = (await live.json()) as {
      result?: { data: { json: { status: string; steps: unknown[] } } };
    }[];
    assert(
      liveBody[0]?.result?.data.json.status === "SUCCESS" &&
        liveBody[0].result.data.json.steps.length === 2,
      "executions.live returns status + steps",
    );

    // 4) Execute is blocked for someone else's workflow.
    const other = await prisma.user.create({
      data: {
        id: `other-${Date.now()}`,
        name: "O",
        email: `o-${Date.now()}@example.test`,
      },
    });
    const foreign = await prisma.workflow.create({
      data: { name: "foreign", userId: other.id },
    });
    const denied = await fetch(`${BASE}/api/trpc/workflows.execute?batch=1`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, origin: ORIGIN },
      body: JSON.stringify({ 0: { json: { id: foreign.id } } }),
    });
    assert(
      denied.status !== 200,
      `execute on another user's workflow is rejected (${denied.status})`,
    );
    await prisma.user.delete({ where: { id: other.id } });

    // 5) Settings: profile + timezone round-trip through better-auth.
    const update = await fetch(`${BASE}/api/auth/update-user`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie, origin: ORIGIN },
      body: JSON.stringify({ name: "E2E Renamed", timezone: "Asia/Colombo" }),
    });
    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    assert(
      update.status === 200 &&
        refreshed.name === "E2E Renamed" &&
        refreshed.timezone === "Asia/Colombo",
      "profile name + timezone saved",
    );
  } finally {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    await prisma.$disconnect();
  }
  console.log("\nE2E HTTP PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

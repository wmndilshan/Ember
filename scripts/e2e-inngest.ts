/**
 * Checks EXECUTION_MODE=inngest end to end: a durable run with a Wait step, and a failing run.
 *
 *   npm run build && INNGEST_DEV=1 EXECUTION_MODE=inngest npx next start -p 3058
 *   npx inngest-cli dev -u http://localhost:3058/api/inngest --no-discovery
 *   npx tsx --conditions=react-server scripts/e2e-inngest.ts
 */
import prisma from "@/lib/db";

const BASE = process.env.BASE ?? "http://localhost:3058";
const ok = (c: unknown, m: string) => {
  console.log(`${c ? "ok  " : "FAIL"} ${m}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const email = `ing-${Date.now()}@example.test`;
  const res = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://localhost:3000",
    },
    body: JSON.stringify({ name: "I", email, password: "password1234" }),
  });
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  try {
    const wf = await prisma.workflow.create({
      data: { name: "ing", userId: user.id },
    });
    const n = (id: string, type: string, data: object) =>
      prisma.node.create({
        data: {
          id: `${wf.id}-${id}`,
          workflowId: wf.id,
          name: id,
          type: type as never,
          position: { x: 0, y: 0 },
          data,
        },
      });
    await n("t", "MANUAL_TRIGGER", { testData: '{"who":"Inngest"}' });
    await n("s", "SET", {
      variableName: "msg",
      fields: [{ key: "text", value: "hi {{who}}" }],
    });
    await n("w", "WAIT", { mode: "duration", amount: 2, unit: "seconds" });
    await n("c", "CODE", {
      variableName: "c",
      code: "return input.msg.text.toUpperCase();",
    });
    for (const [a, b] of [
      ["t", "s"],
      ["s", "w"],
      ["w", "c"],
    ])
      await prisma.connection.create({
        data: {
          workflowId: wf.id,
          fromNodeId: `${wf.id}-${a}`,
          toNodeId: `${wf.id}-${b}`,
          fromOutput: "source-1",
          toInput: "target-1",
        },
      });
    const exec = await fetch(`${BASE}/api/trpc/workflows.execute?batch=1`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie,
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ 0: { json: { id: wf.id } } }),
    });
    const body = (await exec.json()) as any[];
    const id = body[0]?.result?.data?.json?.executionId as string;
    ok(
      exec.status === 200 && id,
      `execute returns an executionId in inngest mode (${exec.status} ${body[0]?.error?.json?.message ?? ""})`,
    );
    let run: any;
    for (let i = 0; i < 60; i++) {
      run = await prisma.execution.findUnique({
        where: { id },
        include: { steps: true },
      });
      if (run && run.status !== "RUNNING") break;
      await sleep(500);
    }
    ok(
      run?.status === "SUCCESS",
      `durable run finished (${run?.status}${run?.error ? `: ${run.error}` : ""})`,
    );
    ok(
      run?.output?.c === "HI INNGEST",
      `Wait step and later nodes ran with the context (${JSON.stringify(run?.output?.c)})`,
    );
    ok(
      run?.steps.length === 4 &&
        run.steps.every((s: any) => s.status === "SUCCESS"),
      "every node recorded as SUCCESS",
    );
    // Failing run is recorded too.
    await prisma.node.update({
      where: { id: `${wf.id}-c` },
      data: { data: { variableName: "c", code: "throw new Error('boom')" } },
    });
    const exec2 = await fetch(`${BASE}/api/trpc/workflows.execute?batch=1`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie,
        origin: "http://localhost:3000",
      },
      body: JSON.stringify({ 0: { json: { id: wf.id } } }),
    });
    const id2 = ((await exec2.json()) as any[])[0]?.result?.data?.json
      ?.executionId as string;
    let run2: any;
    for (let i = 0; i < 60; i++) {
      run2 = await prisma.execution.findUnique({ where: { id: id2 } });
      if (run2 && run2.status !== "RUNNING") break;
      await sleep(500);
    }
    ok(
      run2?.status === "FAILED" && /boom/.test(run2.error ?? ""),
      `failure recorded in inngest mode (${run2?.status}: ${run2?.error})`,
    );
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
})();

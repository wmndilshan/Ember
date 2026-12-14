/**
 * End-to-end engine check against the real database (no HTTP server needed):
 *   Manual → Set → IF → (true) Code / (false) Set, then asserts Execution + ExecutionStep rows.
 * Creates a throwaway user and deletes it (cascading) afterwards.
 *
 *   npx tsx --conditions=react-server scripts/smoke.ts
 */
import { startWorkflowRun } from "@/engine/start";
import prisma from "@/lib/db";

const assert = (condition: unknown, message: string) => {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`ok  ${message}`);
};

async function main() {
  const user = await prisma.user.create({
    data: {
      id: `smoke-${Date.now()}`,
      name: "Smoke",
      email: `smoke-${Date.now()}@example.test`,
    },
  });

  try {
    const workflow = await prisma.workflow.create({
      data: { name: "smoke", userId: user.id },
    });
    const node = (
      id: string,
      type: "MANUAL_TRIGGER" | "SET" | "IF" | "CODE",
      data: object = {},
    ) =>
      prisma.node.create({
        data: {
          id: `${workflow.id}-${id}`,
          workflowId: workflow.id,
          name: id,
          type,
          position: { x: 0, y: 0 },
          data,
        },
      });
    const id = (n: string) => `${workflow.id}-${n}`;

    await node("t", "MANUAL_TRIGGER");
    await node("set", "SET", {
      variableName: "order",
      fields: [
        { key: "total", value: "{{price}}" },
        { key: "qty", value: "3" },
      ],
    });
    await node("if", "IF", {
      conditions: [{ left: "{{order.total}}", operator: "gt", right: "100" }],
      combinator: "and",
    });
    await node("big", "CODE", {
      variableName: "big",
      code: "return input.order.total * input.order.qty;",
    });
    await node("small", "SET", {
      variableName: "small",
      fields: [{ key: "note", value: "cheap" }],
    });
    const edge = (from: string, to: string, out = "source-1") =>
      prisma.connection.create({
        data: {
          workflowId: workflow.id,
          fromNodeId: id(from),
          toNodeId: id(to),
          fromOutput: out,
          toInput: "target-1",
        },
      });
    await edge("t", "set");
    await edge("set", "if");
    await edge("if", "big", "true");
    await edge("if", "small", "false");

    const { executionId, done } = await startWorkflowRun({
      workflowId: workflow.id,
      triggerType: "MANUAL_TRIGGER",
      mode: "test",
      initialData: { price: 250 },
    });
    assert(done, "inline mode returns a completion promise");
    const result = await done;
    assert(result?.context.big === 750, "true branch ran (Code returned 750)");
    assert(result?.context.small === undefined, "false branch did not run");

    const execution = await prisma.execution.findUniqueOrThrow({
      where: { id: executionId },
      include: { steps: true },
    });
    assert(
      execution.status === "SUCCESS" && execution.mode === "test",
      "execution row is SUCCESS / mode=test",
    );
    const status = Object.fromEntries(
      execution.steps.map((s) => [
        s.nodeId.replace(`${workflow.id}-`, ""),
        s.status,
      ]),
    );
    assert(
      JSON.stringify(status) ===
        JSON.stringify({
          t: "SUCCESS",
          set: "SUCCESS",
          if: "SUCCESS",
          big: "SUCCESS",
          small: "SKIPPED",
        }) ||
        (status.t === "SUCCESS" &&
          status.set === "SUCCESS" &&
          status.if === "SUCCESS" &&
          status.big === "SUCCESS" &&
          status.small === "SKIPPED"),
      `step statuses recorded ${JSON.stringify(status)}`,
    );
    const bigStep = execution.steps.find((s) => s.nodeId.endsWith("-big"));
    assert(bigStep?.output === 750, "step output persisted");

    // A failing run is recorded as FAILED with the node's error.
    await prisma.node.update({
      where: { id: id("big") },
      data: { data: { variableName: "big", code: "throw new Error('boom')" } },
    });
    const failed = await startWorkflowRun({
      workflowId: workflow.id,
      triggerType: "MANUAL_TRIGGER",
      initialData: { price: 250 },
    });
    await failed.done;
    const failedRun = await prisma.execution.findUniqueOrThrow({
      where: { id: failed.executionId },
      include: { steps: true },
    });
    assert(
      failedRun.status === "FAILED" && /boom/.test(failedRun.error ?? ""),
      "failed run is FAILED with the error message",
    );
    assert(
      failedRun.steps.find((s) => s.nodeId.endsWith("-big"))?.status ===
        "FAILED",
      "failing step is FAILED",
    );

    // Execution without a matching trigger fails cleanly instead of hanging.
    const noTrigger = await startWorkflowRun({
      workflowId: workflow.id,
      triggerType: "WEBHOOK_TRIGGER",
    });
    await noTrigger.done;
    const noTriggerRun = await prisma.execution.findUniqueOrThrow({
      where: { id: noTrigger.executionId },
    });
    assert(
      noTriggerRun.status === "FAILED" &&
        /no WEBHOOK_TRIGGER/.test(noTriggerRun.error ?? ""),
      "missing trigger is reported",
    );
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
    await prisma.$disconnect();
  }
  console.log("\nSMOKE TEST PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

import { env } from "@/config/env";
import { startWorkflowRun } from "@/engine/start";
import prisma from "@/lib/db";
import { createExecutor, fail, requireFields } from "../../_shared/executor";

const parseInput = (raw: string): Record<string, unknown> => {
  const text = raw.trim();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
      fail("Execute Workflow: input must be a JSON object");
    return parsed as Record<string, unknown>;
  } catch {
    return fail("Execute Workflow: input is not valid JSON");
  }
};

export const executor = createExecutor<{
  workflowId?: string;
  input?: string;
  waitForResult?: boolean | string;
}>({
  name: "execute-workflow",
  defaultVariable: "subWorkflow",
  // The sub-run manages its own steps; wrapping it in another step would nest them.
  inStep: false,
  run: async ({ data, render, userId }) => {
    requireFields("Execute Workflow", data, { workflowId: "Workflow ID" });
    const workflowId = render(data.workflowId).trim();

    const target = await prisma.workflow.findFirst({
      where: { id: workflowId, userId },
      select: { id: true, name: true },
    });
    if (!target)
      return fail("Execute Workflow: workflow not found on your account");

    const initialData = parseInput(render(data.input));
    const wait =
      data.waitForResult === undefined
        ? true
        : data.waitForResult === true || data.waitForResult === "true";

    const { executionId, done } = await startWorkflowRun({
      workflowId: target.id,
      mode: "manual",
      initialData,
    });

    if (!wait || env.EXECUTION_MODE !== "inline" || !done) {
      return {
        output: {
          executionId,
          status: "started",
          workflowName: target.name,
          output: null,
        },
      };
    }

    const result = await done;
    if (!result) return fail(`Execute Workflow: “${target.name}” failed`);

    return {
      output: {
        executionId,
        status: "success",
        workflowName: target.name,
        output: result.context,
      },
    };
  },
});

import { describe, expect, it } from "vitest";
import { store } from "@/test/fake-db";
import { inlineStep } from "../inline-step";
import { runWorkflow } from "../run-workflow";

type N = { id: string; type: string; data?: Record<string, unknown> };
type E = [string, string, string?];

const setup = (nodes: N[], edges: E[]) => {
  store.workflows.set("wf", {
    userId: "user-1",
    nodes: nodes.map((n) => ({ position: { x: 0, y: 0 }, data: {}, ...n })),
    connections: edges.map(([from, to, out], i) => ({
      id: `c${i}`,
      fromNodeId: from,
      toNodeId: to,
      fromOutput: out ?? "source-1",
      toInput: "target-1",
    })),
  });
};

const run = (initialData: Record<string, unknown> = {}, triggerType?: string) =>
  runWorkflow({
    executionId: "ex",
    workflowId: "wf",
    triggerType,
    initialData,
    step: inlineStep,
  });

const statuses = () =>
  Object.fromEntries(
    [...store.steps.entries()].map(([k, v]) => [k.split(":")[1], v.status]),
  );
const setNode = (id: string, vars: string): N => ({
  id,
  type: "SET",
  data: {
    variableName: id,
    fields: vars
      .split(",")
      .map((kv) => ({ key: kv.split("=")[0], value: kv.split("=")[1] })),
  },
});

describe("runWorkflow", () => {
  it("runs a linear chain and passes data through the context", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        {
          id: "a",
          type: "SET",
          data: {
            variableName: "a",
            fields: [{ key: "greeting", value: "hi {{name}}" }],
          },
        },
      ],
      [["t", "a"]],
    );
    const { context } = await run({ name: "Ada" });
    expect(context.a).toEqual({ greeting: "hi Ada" });
    expect(statuses()).toEqual({ t: "SUCCESS", a: "SUCCESS" });
    expect(store.executions.get("ex")?.status).toBe("SUCCESS");
  });

  it("follows only the true branch of an IF and marks the other skipped", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        {
          id: "if",
          type: "IF",
          data: {
            conditions: [{ left: "{{n}}", operator: "gt", right: "5" }],
            combinator: "and",
          },
        },
        setNode("yes", "x=1"),
        setNode("no", "x=2"),
      ],
      [
        ["t", "if"],
        ["if", "yes", "true"],
        ["if", "no", "false"],
      ],
    );
    const { context } = await run({ n: 10 });
    expect(context.yes).toBeDefined();
    expect(context.no).toBeUndefined();
    expect(statuses()).toMatchObject({
      if: "SUCCESS",
      yes: "SUCCESS",
      no: "SKIPPED",
    });
  });

  it("routes a Switch to the matching case and to default otherwise", async () => {
    const nodes: N[] = [
      { id: "t", type: "MANUAL_TRIGGER" },
      {
        id: "sw",
        type: "SWITCH",
        data: { value: "{{kind}}", cases: "a\nb", matchMode: "equals" },
      },
      setNode("ra", "r=a"),
      setNode("rb", "r=b"),
      setNode("rd", "r=d"),
    ];
    const edges: E[] = [
      ["t", "sw"],
      ["sw", "ra", "case-0"],
      ["sw", "rb", "case-1"],
      ["sw", "rd", "default"],
    ];
    setup(nodes, edges);
    expect((await run({ kind: "b" })).context.rb).toBeDefined();
    store.steps.clear();
    const other = (await run({ kind: "zzz" })).context;
    expect(other.rd).toBeDefined();
    expect(other.ra).toBeUndefined();
  });

  it("runs a node reachable from both branches once, after both predecessors", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        setNode("a", "v=1"),
        setNode("b", "v=2"),
        {
          id: "join",
          type: "SET",
          data: {
            variableName: "join",
            fields: [{ key: "sum", value: "{{a.v}}+{{b.v}}" }],
            autoType: false,
          },
        },
      ],
      [
        ["t", "a"],
        ["t", "b"],
        ["a", "join"],
        ["b", "join"],
      ],
    );
    expect((await run()).context.join).toEqual({ sum: "1+2" });
  });

  it("does not run nodes that are not connected to the trigger", async () => {
    setup([{ id: "t", type: "MANUAL_TRIGGER" }, setNode("orphan", "x=1")], []);
    const { context } = await run();
    expect(context.orphan).toBeUndefined();
    expect(statuses().orphan).toBe("SKIPPED");
  });

  it("starts only from the trigger type that fired", async () => {
    setup(
      [
        { id: "m", type: "MANUAL_TRIGGER" },
        { id: "w", type: "WEBHOOK_TRIGGER" },
        setNode("afterM", "x=1"),
        setNode("afterW", "x=2"),
      ],
      [
        ["m", "afterM"],
        ["w", "afterW"],
      ],
    );
    const { context } = await run({}, "WEBHOOK_TRIGGER");
    expect(context.afterW).toBeDefined();
    expect(context.afterM).toBeUndefined();
  });

  it("fails with a clear error when the trigger type is missing", async () => {
    setup([{ id: "t", type: "MANUAL_TRIGGER" }], []);
    await expect(run({}, "WEBHOOK_TRIGGER")).rejects.toThrow(
      /no WEBHOOK_TRIGGER node/,
    );
  });

  it("detects cycles", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        setNode("a", "x=1"),
        setNode("b", "x=2"),
      ],
      [
        ["t", "a"],
        ["a", "b"],
        ["b", "a"],
      ],
    );
    await expect(run()).rejects.toThrow(/cycle/i);
  });

  it("records a failing node and stops the run", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        { id: "bad", type: "JSON_PARSE", data: { source: "not json" } },
        setNode("after", "x=1"),
      ],
      [
        ["t", "bad"],
        ["bad", "after"],
      ],
    );
    await expect(run()).rejects.toThrow(/not valid JSON/);
    expect(statuses()).toMatchObject({ t: "SUCCESS", bad: "FAILED" });
    expect(store.steps.get("ex:bad")?.error).toMatch(/not valid JSON/);
  });

  it("continues past a failing node when continueOnError is set", async () => {
    setup(
      [
        { id: "t", type: "MANUAL_TRIGGER" },
        {
          id: "bad",
          type: "JSON_PARSE",
          data: {
            variableName: "bad",
            source: "nope",
            __settings: { continueOnError: true },
          },
        },
        setNode("after", "x=1"),
      ],
      [
        ["t", "bad"],
        ["bad", "after"],
      ],
    );
    const { context } = await run();
    expect((context.bad as { error: string }).error).toMatch(/not valid JSON/);
    expect(context.after).toBeDefined();
    expect(statuses().bad).toBe("FAILED");
  });
});

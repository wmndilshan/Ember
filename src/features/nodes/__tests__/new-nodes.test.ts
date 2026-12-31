import { describe, expect, it } from "vitest";
import type {
  StepTools,
  WorkflowContext,
} from "@/features/nodes/_shared/executor";
import {
  parseFeed,
  executor as rssExecutor,
} from "@/features/nodes/data/rss/executor";
import { executor as templateExecutor } from "@/features/nodes/data/template/executor";
import { executor as mergeExecutor } from "@/features/nodes/flow/merge/executor";
import { executor as webhookResponseExecutor } from "@/features/nodes/flow/webhook-response/executor";
import { NodeType } from "@/generated/prisma";

const step: StepTools = {
  run: async (_id, fn) => fn(),
  sleep: async () => undefined,
};

const run = (
  executor: (params: never) => Promise<{ output?: unknown }>,
  data: Record<string, unknown>,
  context: WorkflowContext = {},
) =>
  executor({
    data,
    nodeId: "node-1",
    userId: "user-1",
    context,
    step,
    recorder: {
      start: async () => {},
      success: async () => {},
      fail: async () => {},
      skip: async () => {},
    },
    workflowId: "wf-1",
    graph: { nodes: [], connections: [] },
  } as never);

describe("Merge", () => {
  it("appends the outputs of every incoming node", async () => {
    const graph = {
      nodes: [
        { id: "a", type: "HTTP_REQUEST", data: { variableName: "a" } },
        { id: "b", type: "SET", data: { variableName: "b" } },
      ],
      connections: [
        {
          fromNodeId: "a",
          toNodeId: "node-1",
          fromOutput: "source-1",
          toInput: "target-1",
        },
        {
          fromNodeId: "b",
          toNodeId: "node-1",
          fromOutput: "source-1",
          toInput: "target-1",
        },
      ],
    };
    const result = await mergeExecutor({
      data: { mode: "append" },
      nodeId: "node-1",
      userId: "u",
      context: { a: { id: 1 }, b: { id: 2 } },
      step,
      recorder: {
        start: async () => {},
        success: async () => {},
        fail: async () => {},
        skip: async () => {},
      },
      graph,
    } as never);
    expect(result.output).toEqual({
      items: [{ id: 1 }, { id: 2 }],
      count: 2,
    });
  });

  it("merges objects in combine mode", async () => {
    const graph = {
      nodes: [
        { id: "a", type: "SET", data: { variableName: "a" } },
        { id: "b", type: "SET", data: { variableName: "b" } },
      ],
      connections: [
        {
          fromNodeId: "a",
          toNodeId: "node-1",
          fromOutput: "source-1",
          toInput: "target-1",
        },
        {
          fromNodeId: "b",
          toNodeId: "node-1",
          fromOutput: "source-1",
          toInput: "target-1",
        },
      ],
    };
    const result = await mergeExecutor({
      data: { mode: "combine" },
      nodeId: "node-1",
      userId: "u",
      context: { a: { one: 1 }, b: { two: 2 } },
      step,
      recorder: {
        start: async () => {},
        success: async () => {},
        fail: async () => {},
        skip: async () => {},
      },
      graph,
    } as never);
    expect(result.output).toEqual({ one: 1, two: 2 });
  });

  it("requires at least two incoming branches", async () => {
    await expect(
      mergeExecutor({
        data: { mode: "append" },
        nodeId: "node-1",
        userId: "u",
        context: {},
        step,
        recorder: {
          start: async () => {},
          success: async () => {},
          fail: async () => {},
          skip: async () => {},
        },
        graph: { nodes: [], connections: [] },
      } as never),
    ).rejects.toThrow(/at least two/);
  });
});

describe("Template", () => {
  it("renders handlebars against the context", async () => {
    const result = await run(
      templateExecutor,
      {
        template: "Hello {{webhook.body.name}}!",
        format: "text",
      },
      { webhook: { body: { name: "Ada" } } },
    );
    expect(result.output).toBe("Hello Ada!");
  });

  it("parses JSON output", async () => {
    const result = await run(
      templateExecutor,
      {
        template: '{ "name": "{{webhook.body.name}}" }',
        format: "json",
      },
      { webhook: { body: { name: "Ada" } } },
    );
    expect(result.output).toEqual({ name: "Ada" });
  });

  it("rejects invalid JSON output", async () => {
    await expect(
      run(templateExecutor, { template: "{oops", format: "json" }),
    ).rejects.toThrow(/not valid JSON/);
  });
});

describe("RSS Read", () => {
  it("parses RSS 2.0 items", () => {
    const feed = parseFeed(`<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <title>Example</title>
        <link>https://example.com</link>
        <item>
          <title><![CDATA[First &amp; foremost]]></title>
          <link>https://example.com/1</link>
          <description>Hello</description>
          <pubDate>Tue, 01 Jan 2030 00:00:00 GMT</pubDate>
        </item>
        <item><title>Second</title><link>https://example.com/2</link></item>
      </channel></rss>`);
    expect(feed.title).toBe("Example");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0].title).toBe("First & foremost");
    expect(feed.items[0].publishedAt).toBe("Tue, 01 Jan 2030 00:00:00 GMT");
    expect(feed.items[1].title).toBe("Second");
  });

  it("parses Atom entries", () => {
    const feed = parseFeed(`<feed xmlns="http://www.w3.org/2005/Atom">
      <title>Atom</title>
      <entry><title>One</title><link href="https://example.com/one"/><updated>2030-01-01T00:00:00Z</updated></entry>
    </feed>`);
    expect(feed.items[0].link).toBe("https://example.com/one");
    expect(feed.items[0].publishedAt).toBe("2030-01-01T00:00:00Z");
  });
});

describe("Respond to Webhook", () => {
  it("builds a JSON response", async () => {
    const result = await run(
      webhookResponseExecutor,
      {
        status: 201,
        contentType: "json",
        body: '{ "ok": true, "email": "{{webhook.body.email}}" }',
      },
      { webhook: { body: { email: "ada@example.com" } } },
    );
    expect(result.output).toEqual({
      status: 201,
      contentType: "application/json",
      body: { ok: true, email: "ada@example.com" },
    });
  });

  it("defaults the body when empty", async () => {
    const result = await run(webhookResponseExecutor, {});
    expect(result.output).toEqual({
      status: 200,
      contentType: "application/json",
      body: { success: true },
    });
  });
});

describe("new node registry", () => {
  it("registers every new node type", async () => {
    const { specByType } = await import("@/features/nodes/registry/specs");
    const { executors } = await import("@/features/nodes/registry/executors");
    for (const type of [
      NodeType.MERGE,
      NodeType.STOP,
      NodeType.EXECUTE_WORKFLOW,
      NodeType.WEBHOOK_RESPONSE,
      NodeType.TEMPLATE,
      NodeType.RSS_READ,
      NodeType.NOTION,
      NodeType.TWILIO,
      NodeType.SENDGRID,
    ] as const) {
      expect(specByType.has(type), `spec for ${type}`).toBe(true);
      expect(
        executors[type as keyof typeof executors],
        `executor for ${type}`,
      ).toBeTruthy();
    }
  });
});

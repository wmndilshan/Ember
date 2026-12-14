import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { GraphInterrupt } from "@langchain/langgraph";
import { autoLayoutNodes } from "../builder/tools/workflow-context";
import { getAvailableNodeTypesTool } from "../builder/tools/get-available-nodes.tool";
import { rethrowIfInterrupt } from "../builder/tools/is-interrupt-error";
import {
  findInterrupt,
  describeInterrupt,
} from "../builder/server/chat-stream-handler";
import {
  MUTATING_WORKFLOW_TOOLS,
  toolsNodeIncludesMutation,
} from "../builder/mutating-tools";
import { workflowChatStorage } from "../builder/storage/local-chat-storage";
import { LLM } from "../builder/llm/LLM";

describe("Workflow Builder AI Tools & System", () => {
  it("get_available_node_types returns registered node specs", async () => {
    const raw = await getAvailableNodeTypesTool.invoke({ category: "Triggers" });
    const result = JSON.parse(raw);
    assert.ok(result.totalCount > 0);
    assert.ok(result.nodeTypes.some((n: any) => n.type === "WEBHOOK_TRIGGER"));
  });

  it("autoLayoutNodes calculates clean positions for sequential nodes", () => {
    const nodes = [
      { id: "trigger_1", type: "WEBHOOK_TRIGGER", name: "Webhook" },
      { id: "ai_1", type: "GEMINI", name: "Gemini" },
      { id: "slack_1", type: "SLACK", name: "Slack" },
    ];
    const edges = [
      { source: "trigger_1", target: "ai_1" },
      { source: "ai_1", target: "slack_1" },
    ];

    const positioned = autoLayoutNodes(nodes, edges);
    assert.equal(positioned.length, 3);
    assert.ok(positioned[0].position.x < positioned[1].position.x);
    assert.ok(positioned[1].position.x < positioned[2].position.x);
  });

  it("findInterrupt and describeInterrupt extract HITL action request", () => {
    const interruptChunk = {
      __interrupt__: [
        {
          id: "int-123",
          value: {
            actionRequests: [
              {
                name: "generate_full_workflow",
                description: "Build complete workflow with 3 nodes",
                args: { summary: "Webhook to Slack" },
              },
            ],
          },
        },
      ],
    };

    const found = findInterrupt(interruptChunk);
    assert.ok(found);

    const described = describeInterrupt(found);
    assert.equal(described.interruptId, "int-123");
    assert.equal(described.actionRequests[0]?.name, "generate_full_workflow");
  });

  it("local folder chat storage saves, retrieves, updates and deletes messages", async () => {
    const testWf = `wf_test_${Date.now()}`;
    const testThread = `th_test_${Date.now()}`;

    await workflowChatStorage.saveMessages(testWf, testThread, [
      {
        id: "msg-1",
        workflowId: testWf,
        threadId: testThread,
        role: "user",
        content: "Build a Slack notification flow",
        createdAt: new Date().toISOString(),
      },
      {
        id: "msg-2",
        workflowId: testWf,
        threadId: testThread,
        role: "assistant",
        content: "Approval needed",
        createdAt: new Date().toISOString(),
        hitl: {
          status: true,
          resolved: false,
          action: {
            id: "msg-2",
            toolName: "generate_full_workflow",
            toolDescription: "Generate workflow",
            summary: "Create Webhook -> Slack",
          },
        },
      },
    ]);

    const history = await workflowChatStorage.getHistory(testWf, testThread);
    assert.equal(history.length, 2);
    assert.equal(history[0].role, "user");
    assert.equal(history[1].hitl?.status, true);

    // Update HITL status
    await workflowChatStorage.updateHitlDecision(testWf, testThread, "msg-2", "approved");
    const updated = await workflowChatStorage.getHistory(testWf, testThread);
    assert.equal(updated[1].hitl?.status, false);
    assert.equal(updated[1].hitl?.resolved, true);
    assert.equal(updated[1].hitl?.decision, "approved");

    // Clean up
    await workflowChatStorage.deleteThread(testWf, testThread);
    const cleaned = await workflowChatStorage.getHistory(testWf, testThread);
    assert.equal(cleaned.length, 0);
  });

  it("local storage prevents path traversal attacks", async () => {
    const result = await workflowChatStorage.getHistory("../../etc", "../passwd");
    assert.deepEqual(result, []);
  });

  it("LLM defaults detection returns valid provider", () => {
    const detected = LLM.detectDefaultConfig();
    assert.ok(detected.provider);
    assert.ok(detected.model);
  });

  it("rethrowIfInterrupt rethrows GraphInterrupt and ignores other errors", () => {
    const interrupt = new GraphInterrupt([
      { id: "int-1", value: { actionRequests: [] } },
    ]);
    assert.throws(() => rethrowIfInterrupt(interrupt), GraphInterrupt);

    // Non-interrupt errors must not throw from the helper itself.
    rethrowIfInterrupt(new Error("tool failed"));
    rethrowIfInterrupt("string error");
  });

  it("toolsNodeIncludesMutation only flags mutating tool results", () => {
    assert.equal(
      toolsNodeIncludesMutation({
        messages: [{ name: "get_current_workflow" }],
      }),
      false,
    );
    assert.equal(
      toolsNodeIncludesMutation({
        messages: [{ name: "validate_workflow" }],
      }),
      false,
    );
    assert.equal(
      toolsNodeIncludesMutation({
        messages: [{ name: "generate_full_workflow" }],
      }),
      true,
    );
    assert.equal(
      toolsNodeIncludesMutation({
        messages: [
          { name: "get_available_node_types" },
          { name: "add_node" },
        ],
      }),
      true,
    );
    assert.equal(toolsNodeIncludesMutation(null), false);
    assert.ok(MUTATING_WORKFLOW_TOOLS.has("update_node_config"));
    assert.ok(MUTATING_WORKFLOW_TOOLS.has("clear_workflow"));
  });
});

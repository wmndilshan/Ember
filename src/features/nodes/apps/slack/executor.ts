import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";

export const executor = createExecutor<{
  sendMode?: "webhook" | "bot";
  webhookUrl?: string;
  payloadKey?: string;
  credentialId?: string;
  channel?: string;
  content?: string;
  threadTs?: string;
  blocks?: string;
}>({
  name: "slack",
  defaultVariable: "slack",
  run: async ({ data, render, secret }) => {
    requireFields("Slack", data, { content: "Message" });
    const content = render(data.content);

    if (data.sendMode === "bot") {
      requireFields("Slack", data, {
        credentialId: "Slack bot",
        channel: "Channel",
      });
      let blocks: unknown;
      if (data.blocks?.trim()) {
        try {
          blocks = JSON.parse(render(data.blocks));
        } catch {
          fail("Slack: blocks must be valid JSON");
        }
      }
      const token = await secret(data.credentialId, CredentialType.SLACK);
      const { data: response } = await httpRequest(
        "https://slack.com/api/chat.postMessage",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          json: {
            channel: render(data.channel),
            text: content,
            thread_ts: data.threadTs ? render(data.threadTs) : undefined,
            blocks,
          },
        },
      );
      const result = response as {
        ok: boolean;
        error?: string;
        ts?: string;
        channel?: string;
      };
      // Slack answers 200 even for failures.
      if (!result.ok) fail(`Slack: ${result.error ?? "request failed"}`);
      return {
        output: {
          ok: true,
          ts: result.ts,
          channel: result.channel,
          messageContent: content,
        },
      };
    }

    requireFields("Slack", data, { webhookUrl: "Webhook URL" });
    await httpRequest(render(data.webhookUrl), {
      method: "POST",
      json: { [data.payloadKey || "text"]: content },
    });
    return { output: { ok: true, messageContent: content } };
  },
});

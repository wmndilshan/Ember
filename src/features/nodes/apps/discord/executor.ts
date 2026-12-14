import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asBool } from "../../_shared/params";

export const executor = createExecutor<{
  webhookUrl?: string;
  content?: string;
  username?: string;
  avatarUrl?: string;
  embedTitle?: string;
  embedDescription?: string;
  embedUrl?: string;
  embedColor?: string;
  tts?: boolean | string;
}>({
  name: "discord",
  defaultVariable: "discord",
  run: async ({ data, render }) => {
    requireFields("Discord", data, { webhookUrl: "Webhook URL" });
    const content = render(data.content).slice(0, 2000);
    const hasEmbed = !!(
      data.embedTitle?.trim() || data.embedDescription?.trim()
    );
    if (!content && !hasEmbed) fail("Discord: add a message or an embed");

    let color: number | undefined;
    if (data.embedColor?.trim()) {
      const parsed = Number.parseInt(data.embedColor.replace("#", ""), 16);
      color = Number.isNaN(parsed) ? undefined : parsed;
    }

    const { data: response } = await httpRequest(render(data.webhookUrl), {
      method: "POST",
      query: { wait: "true" },
      json: {
        content: content || undefined,
        username: data.username ? render(data.username) : undefined,
        avatar_url: data.avatarUrl ? render(data.avatarUrl) : undefined,
        tts: asBool(data.tts) || undefined,
        embeds: hasEmbed
          ? [
              {
                title: render(data.embedTitle) || undefined,
                description:
                  render(data.embedDescription).slice(0, 4096) || undefined,
                url: data.embedUrl ? render(data.embedUrl) : undefined,
                color,
              },
            ]
          : undefined,
      },
    });
    return {
      output: {
        messageId: (response as { id?: string })?.id,
        messageContent: content,
      },
    };
  },
});

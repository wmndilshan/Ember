/** A tiny OpenAI-compatible server (embeddings + tool-calling chat) so RAG/agent tests need no API keys. */
import { createServer, type Server } from "node:http";

export const DIMS = 64;
const embedText = (text: string) => {
  const v = new Array(DIMS).fill(0);
  for (const word of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    let h = 0;
    for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    v[h % DIMS] += 1;
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
};

export const seenChats: any[] = [];
const fake = createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
  });
  req.on("end", () => {
    const json = body ? JSON.parse(body) : {};
    res.setHeader("content-type", "application/json");
    if (req.url?.endsWith("/embeddings")) {
      const inputs: string[] = Array.isArray(json.input)
        ? json.input
        : [json.input];
      return res.end(
        JSON.stringify({
          object: "list",
          model: json.model,
          data: inputs.map((t, i) => ({
            object: "embedding",
            index: i,
            embedding: embedText(t),
          })),
          usage: { prompt_tokens: 1, total_tokens: 1 },
        }),
      );
    }
    if (req.url?.endsWith("/chat/completions")) {
      seenChats.push(json);
      const msgs: any[] = json.messages ?? [];
      const last = msgs[msgs.length - 1];
      const lastUser = [...msgs].reverse().find((m) => m.role === "user");
      const userText =
        typeof lastUser?.content === "string"
          ? lastUser.content
          : JSON.stringify(lastUser?.content);
      const base = {
        id: "chatcmpl-1",
        object: "chat.completion",
        created: 0,
        model: json.model,
        usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 },
      };
      const reply = (message: object, finish: string) =>
        res.end(
          JSON.stringify({
            ...base,
            choices: [{ index: 0, message, finish_reason: finish }],
          }),
        );

      if (last?.role === "tool") {
        // Answer using whatever the knowledge tool returned.
        return reply(
          {
            role: "assistant",
            content: `According to the docs: ${String(last.content).slice(0, 400)}`,
          },
          "stop",
        );
      }
      const search = json.tools?.find(
        (t: any) => t.function?.name === "search_knowledge",
      );
      if (search && /refund|return/i.test(userText)) {
        return reply(
          {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "call_1",
                type: "function",
                function: {
                  name: "search_knowledge",
                  arguments: JSON.stringify({ query: "refund policy days" }),
                },
              },
            ],
          },
          "tool_calls",
        );
      }
      const earlier =
        msgs.filter((m) => m.role === "user").length > 1
          ? " (I remember the earlier messages.)"
          : "";
      return reply(
        { role: "assistant", content: `Echo: ${userText}${earlier}` },
        "stop",
      );
    }
    res.statusCode = 404;
    res.end("{}");
  });
});

export const startFakeLlm = (port: number): Promise<Server> =>
  new Promise((resolve) => fake.listen(port, () => resolve(fake)));

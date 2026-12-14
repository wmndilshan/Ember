import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { addCredential } from "@/test/fake-db";
import { runNode, stubFetch } from "@/test/helpers";

const U = "user-1";
const cred = (id: string, type: string, value: string) =>
  addCredential({ id, userId: U, type, name: id, value });

describe("HTTP Request", () => {
  it("builds query, headers, bearer auth and JSON body, and parses JSON", async () => {
    cred("s1", "SECRET", "tok123");
    const calls = stubFetch(() => ({ hello: "world" }));
    const { context } = await runNode(
      "HTTP_REQUEST",
      {
        variableName: "api",
        method: "POST",
        endpoint: "https://api.test/items/{{id}}",
        query: [{ key: "page", value: "{{page}}" }],
        headers: [{ key: "X-Trace", value: "t-{{id}}" }],
        authType: "bearer",
        credentialId: "s1",
        bodyType: "json",
        body: '{"name":"{{name}}"}',
      },
      { id: 7, page: 2, name: "Ada" },
    );
    expect(calls[0].url).toBe("https://api.test/items/7?page=2");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].headers).toMatchObject({
      authorization: "Bearer tok123",
      "x-trace": "t-7",
      "content-type": "application/json",
    });
    expect(calls[0].body).toEqual({ name: "Ada" });
    expect(context.api).toMatchObject({
      status: 200,
      ok: true,
      data: { hello: "world" },
    });
  });

  it("supports basic auth, custom header auth and form bodies", async () => {
    cred("s1", "SECRET", "user:pass");
    const calls = stubFetch();
    await runNode("HTTP_REQUEST", {
      method: "POST",
      endpoint: "https://a.test",
      authType: "basic",
      credentialId: "s1",
      bodyType: "form",
      formFields: [{ key: "a", value: "1" }],
    });
    expect(calls[0].headers.authorization).toBe(
      `Basic ${Buffer.from("user:pass").toString("base64")}`,
    );
    expect(calls[0].headers["content-type"]).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(calls[0].body).toBe("a=1");

    cred("s2", "SECRET", "key-1");
    await runNode("HTTP_REQUEST", {
      endpoint: "https://a.test",
      authType: "header",
      authHeader: "X-Api-Key",
      credentialId: "s2",
    });
    expect(calls[1].headers["x-api-key"]).toBe("key-1");
  });

  it("renders {{secrets.NAME}} in templates without leaking it into the context", async () => {
    addCredential({
      id: "k",
      userId: U,
      type: "SECRET",
      name: "MY_KEY",
      value: "shh",
    });
    const calls = stubFetch();
    const { context } = await runNode("HTTP_REQUEST", {
      endpoint: "https://a.test",
      headers: [{ key: "X-Key", value: "{{secrets.MY_KEY}}" }],
    });
    expect(calls[0].headers["x-key"]).toBe("shh");
    expect(JSON.stringify(context)).not.toContain("shh");
  });

  it("throws on non-2xx unless neverError is set", async () => {
    stubFetch(
      () =>
        new Response('{"error":"nope"}', {
          status: 404,
          statusText: "Not Found",
          headers: { "content-type": "application/json" },
        }),
    );
    await expect(
      runNode("HTTP_REQUEST", { endpoint: "https://a.test" }),
    ).rejects.toThrow(/HTTP 404/);
    const { context } = await runNode("HTTP_REQUEST", {
      variableName: "r",
      endpoint: "https://a.test",
      neverError: true,
    });
    expect(context.r).toMatchObject({ status: 404, ok: false });
  });

  it("validates JSON bodies and required fields", async () => {
    stubFetch();
    await expect(
      runNode("HTTP_REQUEST", {
        method: "POST",
        endpoint: "https://a.test",
        bodyType: "json",
        body: "{oops",
      }),
    ).rejects.toThrow(/not valid JSON/);
    await expect(runNode("HTTP_REQUEST", {})).rejects.toThrow(
      /URL is required/,
    );
  });

  it("retries transient failures per the node's retry setting", async () => {
    let n = 0;
    stubFetch(() =>
      ++n < 3 ? new Response("boom", { status: 503 }) : { ok: true },
    );
    const { context } = await runNode("HTTP_REQUEST", {
      variableName: "r",
      endpoint: "https://a.test",
      __settings: { retries: 3 },
    });
    expect(n).toBe(3);
    expect((context.r as { status: number }).status).toBe(200);
  });

  it("does not retry client errors", async () => {
    let n = 0;
    stubFetch(() => {
      n++;
      return new Response("bad", { status: 400 });
    });
    await expect(
      runNode("HTTP_REQUEST", {
        endpoint: "https://a.test",
        __settings: { retries: 3 },
      }),
    ).rejects.toThrow();
    expect(n).toBe(1);
  });
});

describe("data nodes", () => {
  it("Set converts types when autoType is on", async () => {
    const { context } = await runNode(
      "SET",
      {
        variableName: "f",
        fields: [
          { key: "n", value: "42" },
          { key: "b", value: "true" },
          { key: "o", value: '{"x":1}' },
          { key: "s", value: "hello {{who}}" },
        ],
      },
      { who: "you" },
    );
    expect(context.f).toEqual({ n: 42, b: true, o: { x: 1 }, s: "hello you" });
  });

  it("Datetime adds, formats in a timezone and diffs", async () => {
    let r = await runNode("DATETIME", {
      variableName: "d",
      operation: "add",
      base: "2026-01-01T00:00:00Z",
      amount: 36,
      unit: "hours",
      timezone: "Asia/Colombo",
      format: "YYYY-MM-DD HH:mm",
    });
    expect(r.context.d).toMatchObject({
      iso: "2026-01-02T12:00:00.000Z",
      formatted: "2026-01-02 17:30",
    });
    r = await runNode("DATETIME", {
      variableName: "d",
      operation: "diff",
      base: "2026-01-01T00:00:00Z",
      other: "2026-01-03T00:00:00Z",
      unit: "days",
    });
    expect((r.context.d as { diff: number }).diff).toBe(2);
  });

  it("Code runs JavaScript with the context as `input` and times out loops", async () => {
    const r = await runNode(
      "CODE",
      { variableName: "c", code: "return input.items.map(x => x * 2);" },
      { items: [1, 2] },
    );
    expect(r.context.c).toEqual([2, 4]);
    await expect(runNode("CODE", { code: "while(true){}" })).rejects.toThrow();
  });

  it("Filter keeps matching items", async () => {
    const r = await runNode(
      "FILTER",
      {
        variableName: "f",
        list: "rows",
        field: "ok",
        operator: "equals",
        value: "true",
      },
      { rows: [{ ok: true }, { ok: false }, { ok: true }] },
    );
    expect((r.context.f as { count: number }).count).toBe(2);
  });

  it("Wait validates its input and rejects absurd durations", async () => {
    await expect(
      runNode("WAIT", { mode: "duration", amount: "x" }),
    ).rejects.toThrow();
    await expect(
      runNode("WAIT", { mode: "duration", amount: 99, unit: "days" }),
    ).rejects.toThrow(/maximum/);
    const r = await runNode("WAIT", {
      mode: "until",
      until: "2000-01-01T00:00:00Z",
    });
    expect(r.context).toBeDefined();
  });
});

describe("messaging nodes", () => {
  it("Discord sends content + embed and waits for the message id", async () => {
    const calls = stubFetch(() => ({ id: "m1" }));
    const { context } = await runNode(
      "DISCORD",
      {
        variableName: "d",
        webhookUrl: "https://discord.test/hook",
        content: "hi {{n}}",
        embedTitle: "T",
        embedColor: "#ff0000",
      },
      { n: "x" },
    );
    expect(calls[0].url).toContain("wait=true");
    expect(calls[0].body).toMatchObject({
      content: "hi x",
      embeds: [{ title: "T", color: 0xff0000 }],
    });
    expect((context.d as { messageId: string }).messageId).toBe("m1");
    await expect(
      runNode("DISCORD", { webhookUrl: "https://d.test" }),
    ).rejects.toThrow(/message or an embed/);
  });

  it("Slack webhook uses the configured payload key", async () => {
    const calls = stubFetch();
    await runNode("SLACK", {
      sendMode: "webhook",
      webhookUrl: "https://hooks.test/x",
      content: "yo",
      payloadKey: "text",
    });
    expect(calls[0].body).toEqual({ text: "yo" });
  });

  it("Slack bot mode posts with a token and surfaces Slack's error field", async () => {
    cred("sl", "SLACK", "xoxb-1");
    const calls = stubFetch(() => ({ ok: true, ts: "1.2", channel: "C1" }));
    const { context } = await runNode("SLACK", {
      variableName: "s",
      sendMode: "bot",
      credentialId: "sl",
      channel: "#general",
      content: "hi",
      threadTs: "9.9",
    });
    expect(calls[0].headers.authorization).toBe("Bearer xoxb-1");
    expect(calls[0].body).toMatchObject({
      channel: "#general",
      text: "hi",
      thread_ts: "9.9",
    });
    expect((context.s as { ts: string }).ts).toBe("1.2");

    stubFetch(() => ({ ok: false, error: "channel_not_found" }));
    await expect(
      runNode("SLACK", {
        sendMode: "bot",
        credentialId: "sl",
        channel: "#x",
        content: "hi",
      }),
    ).rejects.toThrow(/channel_not_found/);
  });

  it("Telegram sends messages, photos and documents", async () => {
    cred("tg", "TELEGRAM", "BOT:TOKEN");
    const calls = stubFetch(() => ({
      result: { message_id: 5, chat: { id: 99 } },
    }));
    const { context } = await runNode(
      "TELEGRAM",
      {
        variableName: "t",
        credentialId: "tg",
        operation: "sendMessage",
        chatId: "{{c}}",
        text: "yo",
        parseMode: "HTML",
        silent: true,
      },
      { c: 99 },
    );
    expect(calls[0].url).toBe(
      "https://api.telegram.org/botBOT:TOKEN/sendMessage",
    );
    expect(calls[0].body).toMatchObject({
      chat_id: "99",
      text: "yo",
      parse_mode: "HTML",
      disable_notification: true,
    });
    expect(context.t).toEqual({ messageId: 5, chatId: 99 });

    await runNode("TELEGRAM", {
      credentialId: "tg",
      operation: "sendPhoto",
      chatId: "1",
      fileUrl: "https://x/y.png",
      caption: "c",
    });
    expect(calls[1].url).toContain("/sendPhoto");
    expect(calls[1].body).toMatchObject({
      photo: "https://x/y.png",
      caption: "c",
    });
    await runNode("TELEGRAM", {
      credentialId: "tg",
      operation: "sendDocument",
      chatId: "1",
      fileUrl: "https://x/d.pdf",
    });
    expect(calls[2].body).toMatchObject({ document: "https://x/d.pdf" });
  });

  describe("WhatsApp", () => {
    const base = { credentialId: "wa", to: "+94 77 123 4567" };
    const withCred = () =>
      cred(
        "wa",
        "WHATSAPP",
        JSON.stringify({
          accessToken: "EAAB",
          phoneNumberId: "555",
          apiVersion: "v20.0",
        }),
      );

    it("sends text to the cleaned number with the configured API version", async () => {
      withCred();
      const calls = stubFetch(() => ({ messages: [{ id: "wamid.9" }] }));
      const { context } = await runNode(
        "WHATSAPP",
        {
          ...base,
          variableName: "w",
          operation: "sendText",
          text: "Hello {{n}}",
        },
        { n: "Ada" },
      );
      expect(calls[0].url).toBe(
        "https://graph.facebook.com/v20.0/555/messages",
      );
      expect(calls[0].headers.authorization).toBe("Bearer EAAB");
      expect(calls[0].body).toMatchObject({
        messaging_product: "whatsapp",
        to: "94771234567",
        type: "text",
        text: { body: "Hello Ada" },
      });
      expect(context.w).toEqual({
        messageId: "wamid.9",
        to: "94771234567",
        status: "accepted",
      });
    });

    it("sends templates with body parameters", async () => {
      withCred();
      const calls = stubFetch(() => ({ messages: [{ id: "x" }] }));
      await runNode(
        "WHATSAPP",
        {
          ...base,
          operation: "sendTemplate",
          templateName: "order_update",
          languageCode: "en",
          templateParams: "{{a}}\n{{b}}",
        },
        { a: "A1", b: "B2" },
      );
      expect(calls[0].body.template).toEqual({
        name: "order_update",
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: "A1" },
              { type: "text", text: "B2" },
            ],
          },
        ],
      });
    });

    it("sends media by URL or id, and reactions", async () => {
      withCred();
      const calls = stubFetch(() => ({ messages: [{ id: "x" }] }));
      await runNode("WHATSAPP", {
        ...base,
        operation: "sendMedia",
        mediaType: "document",
        mediaUrl: "https://x/f.pdf",
        caption: "cap",
        filename: "f.pdf",
      });
      expect(calls[0].body).toMatchObject({
        type: "document",
        document: {
          link: "https://x/f.pdf",
          caption: "cap",
          filename: "f.pdf",
        },
      });
      await runNode("WHATSAPP", {
        ...base,
        operation: "sendMedia",
        mediaType: "image",
        mediaId: "M1",
      });
      expect(calls[1].body.image).toEqual({ id: "M1" });
      await runNode("WHATSAPP", {
        ...base,
        operation: "sendReaction",
        reactToMessageId: "wamid.1",
        emoji: "❤️",
      });
      expect(calls[2].body).toMatchObject({
        type: "reaction",
        reaction: { message_id: "wamid.1", emoji: "❤️" },
      });
    });

    it("validates credentials and inputs", async () => {
      cred("wa-partial", "WHATSAPP", JSON.stringify({ accessToken: "x" }));
      await expect(
        runNode("WHATSAPP", {
          credentialId: "wa-partial",
          to: "1",
          operation: "sendText",
          text: "hi",
        }),
      ).rejects.toThrow(/phone number ID/);
      withCred();
      stubFetch();
      await expect(
        runNode("WHATSAPP", {
          ...base,
          operation: "sendMedia",
          mediaType: "image",
        }),
      ).rejects.toThrow(/media URL or a media id/);
      await expect(
        runNode("WHATSAPP", { credentialId: "wa", to: "abc", text: "x" }),
      ).rejects.toThrow(/no digits/);
    });

    it("explains common Meta errors in plain language", async () => {
      withCred();
      stubFetch(
        () =>
          new Response(
            JSON.stringify({
              error: {
                message: "(#131030) Recipient phone number not in allowed list",
              },
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          ),
      );
      await expect(
        runNode("WHATSAPP", { ...base, operation: "sendText", text: "hi" }),
      ).rejects.toThrow(/API setup page/);
      stubFetch(
        () =>
          new Response(
            JSON.stringify({
              error: { message: "(#131047) Re-engagement message" },
            }),
            { status: 400, headers: { "content-type": "application/json" } },
          ),
      );
      await expect(
        runNode("WHATSAPP", { ...base, operation: "sendText", text: "hi" }),
      ).rejects.toThrow(/template/);
    });

    it("marks a successful send as only accepted", async () => {
      withCred();
      stubFetch(() => ({ messages: [{ id: "wamid.1" }] }));
      const { context } = await runNode("WHATSAPP", {
        ...base,
        variableName: "w",
        operation: "sendText",
        text: "hi",
      });
      expect((context.w as { status: string }).status).toBe("accepted");
    });

    it("refuses a secret of the wrong type or owner", async () => {
      addCredential({
        id: "other",
        userId: "someone-else",
        type: "WHATSAPP",
        name: "o",
        value: "{}",
      });
      await expect(
        runNode("WHATSAPP", { credentialId: "other", to: "1", text: "x" }),
      ).rejects.toThrow(/secret was not found/);
    });
  });
});

describe("GitHub", () => {
  const setup = () => {
    cred("gh", "GITHUB", "ghp_x");
    return stubFetch((c) =>
      c.url.endsWith("/labels")
        ? [{ name: "a" }, { name: "b" }]
        : c.url.split("?")[0].endsWith("/issues") && c.method === "GET"
          ? [{ id: 1, number: 1, html_url: "u1", title: "t1", state: "open" }]
          : {
              id: 1,
              number: 12,
              html_url: "https://github.com/o/r/issues/12",
              title: "T",
              state: "open",
            },
    );
  };
  const base = { credentialId: "gh", owner: "o", repo: "r" };

  it("creates issues with labels and assignees", async () => {
    const calls = setup();
    const { context } = await runNode(
      "GITHUB",
      {
        ...base,
        variableName: "g",
        operation: "create_issue",
        title: "Bug {{n}}",
        body: "b",
        labels: "bug, p1",
        assignees: "me",
      },
      { n: 3 },
    );
    expect(calls[0].url).toBe("https://api.github.com/repos/o/r/issues");
    expect(calls[0].headers.authorization).toBe("Bearer ghp_x");
    expect(calls[0].body).toMatchObject({
      title: "Bug 3",
      labels: ["bug", "p1"],
      assignees: ["me"],
    });
    expect((context.g as { number: number }).number).toBe(12);
  });

  it("comments, closes, labels and lists", async () => {
    const calls = setup();
    await runNode("GITHUB", {
      ...base,
      operation: "create_comment",
      issueNumber: "5",
      body: "hi",
    });
    expect(calls[0].url).toContain("/issues/5/comments");
    await runNode("GITHUB", {
      ...base,
      operation: "close_issue",
      issueNumber: "5",
    });
    expect(calls[1]).toMatchObject({ method: "PATCH" });
    expect(calls[1].body).toEqual({ state: "closed" });
    await runNode("GITHUB", {
      ...base,
      operation: "add_labels",
      issueNumber: "5",
      labels: "a,b",
    });
    expect(calls[2].body).toEqual({ labels: ["a", "b"] });
    const { context } = await runNode("GITHUB", {
      ...base,
      variableName: "l",
      operation: "list_issues",
      state: "closed",
      perPage: 5,
    });
    expect(calls[3].url).toContain("state=closed");
    expect(calls[3].url).toContain("per_page=5");
    expect((context.l as { count: number }).count).toBe(1);
  });

  it("requires an issue number for issue-specific operations", async () => {
    setup();
    await expect(
      runNode("GITHUB", { ...base, operation: "close_issue" }),
    ).rejects.toThrow(/Issue number is required/);
  });
});

describe("AI nodes", () => {
  it("requires a key, model and prompt", async () => {
    await expect(runNode("OPENAI", {})).rejects.toThrow(/API key is required/);
    cred("ai", "OPENAI", "sk-1");
    await expect(
      runNode("OPENAI", { credentialId: "ai", model: "gpt-4o-mini" }),
    ).rejects.toThrow(/User prompt is required/);
  });
});

describe("Google nodes", () => {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const sa = () =>
    cred(
      "g",
      "GOOGLE_SERVICE_ACCOUNT",
      JSON.stringify({ client_email: "sa@p.iam", private_key: privateKey }),
    );
  const google = (
    api: (c: { url: string; method: string; body: any }) => unknown,
  ) =>
    stubFetch((c) =>
      c.url.includes("oauth2.googleapis.com/token")
        ? { access_token: "ya29" }
        : api(c),
    );

  it("exchanges a signed JWT for a token with the right scope and subject", async () => {
    sa();
    const calls = google(() => ({ id: "m1", threadId: "t1" }));
    await runNode("GMAIL", {
      credentialId: "g",
      sendAs: "me@corp.com",
      to: "a@b.c",
      subject: "Héllo",
      body: "hi",
    });
    expect(calls[0].url).toBe("https://oauth2.googleapis.com/token");
    const form = new URLSearchParams(calls[0].body as string);
    expect(form.get("grant_type")).toBe(
      "urn:ietf:params:oauth:grant-type:jwt-bearer",
    );
    const claims = JSON.parse(
      Buffer.from(
        (form.get("assertion") as string).split(".")[1],
        "base64url",
      ).toString(),
    );
    expect(claims).toMatchObject({
      iss: "sa@p.iam",
      scope: "https://www.googleapis.com/auth/gmail.send",
      sub: "me@corp.com",
    });
    expect(calls[1].headers.authorization).toBe("Bearer ya29");
    const raw = Buffer.from(calls[1].body.raw, "base64url").toString();
    expect(raw).toContain("To: a@b.c");
    expect(raw).toContain("Subject: =?UTF-8?B?"); // non-ASCII subject is encoded
  });

  it("Sheets appends by header mapping, reads records, updates and clears", async () => {
    sa();
    const calls = google((c) => {
      if (
        c.url.includes("%211%3A1") ||
        c.url.includes("!1:1") ||
        c.url.includes("1%3A1")
      )
        return { values: [["Name", "Email", "Plan"]] };
      if (c.method === "GET")
        return {
          values: [
            ["Name", "Age"],
            ["Ada", "36"],
          ],
        };
      return { updates: { updatedRange: "Sheet1!A5:C5", updatedRows: 1 } };
    });
    const base = { credentialId: "g", spreadsheetId: "SID", range: "Sheet1" };
    const append = await runNode(
      "GOOGLE_SHEETS",
      {
        ...base,
        variableName: "s",
        operation: "append",
        appendMode: "columns",
        columns: [
          { key: "Email", value: "{{e}}" },
          { key: "Name", value: "{{n}}" },
        ],
      },
      { e: "a@b.c", n: "Ada" },
    );
    const post = calls.find(
      (c) => c.method === "POST" && c.url.includes(":append"),
    );
    expect(post?.body).toEqual({ values: [["Ada", "a@b.c", ""]] }); // ordered by sheet headers, missing → ""
    expect((append.context.s as { updatedRange: string }).updatedRange).toBe(
      "Sheet1!A5:C5",
    );

    await expect(
      runNode("GOOGLE_SHEETS", {
        ...base,
        operation: "append",
        appendMode: "columns",
        columns: [{ key: "Nope", value: "x" }],
      }),
    ).rejects.toThrow(/no column header named "Nope"/);

    const read = await runNode("GOOGLE_SHEETS", {
      ...base,
      variableName: "s",
      operation: "read",
    });
    expect(read.context.s).toMatchObject({
      records: [{ Name: "Ada", Age: "36" }],
      count: 2,
    });

    await runNode("GOOGLE_SHEETS", {
      ...base,
      operation: "update",
      range: "Sheet1!A1:B1",
      updateValues: "x | y",
    });
    expect(
      calls.some(
        (c) =>
          c.method === "PUT" &&
          JSON.stringify(c.body) === '{"values":[["x","y"]]}',
      ),
    ).toBe(true);
    await runNode("GOOGLE_SHEETS", { ...base, operation: "clear" });
    expect(calls.some((c) => c.url.endsWith(":clear"))).toBe(true);
  });

  it("Drive lists, uploads (multipart), creates folders, downloads and deletes", async () => {
    sa();
    const calls = google((c) => {
      if (c.method === "DELETE") return new Response(null, { status: 204 });
      if (c.url.includes("alt=media"))
        return new Response("file text", {
          status: 200,
          headers: { "content-type": "text/plain" },
        });
      return { id: "f1", name: "n", files: [{ id: "a", name: "A" }] };
    });
    const base = { credentialId: "g" };
    expect(
      (
        await runNode("GOOGLE_DRIVE", {
          ...base,
          variableName: "d",
          operation: "list",
          query: "name contains 'x'",
          folderId: "FOLD",
        })
      ).context.d,
    ).toMatchObject({ count: 1 });
    expect(
      decodeURIComponent((calls.at(-1)?.url ?? "").replace(/\+/g, " ")),
    ).toContain("(name contains 'x') and 'FOLD' in parents");
    await runNode("GOOGLE_DRIVE", {
      ...base,
      operation: "upload",
      fileName: "a.txt",
      content: "body",
      mimeType: "text/plain",
      folderId: "FOLD",
    });
    const up = calls.at(-1);
    expect(up?.headers["content-type"]).toMatch(
      /^multipart\/related; boundary=/,
    );
    expect(String(up?.body)).toContain('"parents":["FOLD"]');
    await runNode("GOOGLE_DRIVE", {
      ...base,
      operation: "createFolder",
      folderName: "New",
    });
    expect(calls.at(-1)?.body).toMatchObject({
      name: "New",
      mimeType: "application/vnd.google-apps.folder",
    });
    expect(
      (
        await runNode("GOOGLE_DRIVE", {
          ...base,
          variableName: "d",
          operation: "download",
          fileId: "f1",
        })
      ).context.d,
    ).toEqual({ content: "file text" });
    expect(
      (
        await runNode("GOOGLE_DRIVE", {
          ...base,
          variableName: "d",
          operation: "delete",
          fileId: "f1",
        })
      ).context.d,
    ).toEqual({ deleted: true, id: "f1" });
  });

  it("Calendar creates events with attendees and validates dates", async () => {
    sa();
    const calls = google(() => ({
      id: "e1",
      htmlLink: "https://cal/e1",
      items: [{ id: "x" }],
    }));
    const base = { credentialId: "g", calendarId: "me@x.com" };
    const r = await runNode("GOOGLE_CALENDAR", {
      ...base,
      variableName: "e",
      operation: "create",
      summary: "Sync",
      start: "2026-02-01T10:00:00Z",
      end: "2026-02-01T11:00:00Z",
      timeZone: "UTC",
      attendees: "a@b.c, d@e.f",
      location: "HQ",
    });
    expect(calls.at(-1)?.body).toMatchObject({
      summary: "Sync",
      location: "HQ",
      attendees: [{ email: "a@b.c" }, { email: "d@e.f" }],
      start: { dateTime: "2026-02-01T10:00:00.000Z", timeZone: "UTC" },
    });
    expect(r.context.e).toEqual({ id: "e1", link: "https://cal/e1" });
    await expect(
      runNode("GOOGLE_CALENDAR", {
        ...base,
        operation: "create",
        summary: "x",
        start: "garbage",
        end: "2026-02-01T11:00:00Z",
      }),
    ).rejects.toThrow(/valid date/);
    expect(
      (
        await runNode("GOOGLE_CALENDAR", {
          ...base,
          variableName: "e",
          operation: "list",
          timeMin: "2026-02-01T00:00:00Z",
        })
      ).context.e,
    ).toMatchObject({ count: 1 });
    expect(
      await runNode("GOOGLE_CALENDAR", {
        ...base,
        variableName: "e",
        operation: "delete",
        eventId: "e1",
      }).catch((e) => e),
    ).toBeDefined();
  });

  it("rejects a service account without a private key", async () => {
    cred("g", "GOOGLE_SERVICE_ACCOUNT", JSON.stringify({ client_email: "x" }));
    stubFetch();
    await expect(
      runNode("GOOGLE_DRIVE", { credentialId: "g" }),
    ).rejects.toThrow(/client_email and private_key/);
  });
});

describe("Email (SMTP)", () => {
  it("builds the message from the SMTP account and options", async () => {
    cred(
      "smtp",
      "SMTP",
      JSON.stringify({
        host: "smtp.test",
        port: "465",
        user: "u@test",
        pass: "p",
        from: "Bot <bot@test>",
      }),
    );
    const sendMail = vi.fn(async () => ({
      messageId: "<id>",
      accepted: ["a@b.c"],
      rejected: [],
    }));
    const createTransport = vi.fn(() => ({ sendMail }));
    vi.doMock("nodemailer", () => ({ default: { createTransport } }));
    vi.resetModules();
    const { runNode: freshRun } = await import("@/test/helpers");
    const { addCredential: add } = await import("@/test/fake-db");
    add({
      id: "smtp",
      userId: U,
      type: "SMTP",
      name: "smtp",
      value: JSON.stringify({
        host: "smtp.test",
        port: "465",
        user: "u@test",
        pass: "p",
        from: "Bot <bot@test>",
      }),
    });
    const { context } = await freshRun(
      "EMAIL",
      {
        variableName: "m",
        credentialId: "smtp",
        to: "a@b.c",
        cc: "c@d.e",
        subject: "Hi {{n}}",
        body: "<b>x</b>",
        format: "html",
        attachments: "https://x/y.pdf",
      },
      { n: "Ada" },
    );
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "smtp.test",
        port: 465,
        secure: true,
        auth: { user: "u@test", pass: "p" },
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Bot <bot@test>",
        to: "a@b.c",
        cc: "c@d.e",
        subject: "Hi Ada",
        html: "<b>x</b>",
        attachments: [{ path: "https://x/y.pdf" }],
      }),
    );
    expect(context.m).toMatchObject({ messageId: "<id>" });
    vi.doUnmock("nodemailer");
  });
});

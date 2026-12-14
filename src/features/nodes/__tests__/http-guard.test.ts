import { afterEach, describe, expect, it, vi } from "vitest";
import { runNode, stubFetch } from "@/test/helpers";

afterEach(() => vi.unstubAllEnvs());

describe("HTTP Request network guard", () => {
  it("refuses internal addresses before any request is made", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    const calls = stubFetch();
    await expect(
      runNode("HTTP_REQUEST", {
        endpoint: "http://169.254.169.254/latest/meta-data/",
      }),
    ).rejects.toThrow(/private network/);
    await expect(
      runNode("HTTP_REQUEST", { endpoint: "http://127.0.0.1:5432" }),
    ).rejects.toThrow(/private network/);
    expect(calls).toHaveLength(0);
  });

  it("follows redirects but re-checks every hop", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    let hops = 0;
    stubFetch(() => {
      hops++;
      return new Response(null, {
        status: 302,
        headers: { location: "http://10.0.0.7/admin" },
      });
    });
    // 8.8.8.8 is public; its redirect to a private address must be refused.
    await expect(
      runNode("HTTP_REQUEST", { endpoint: "http://8.8.8.8/start" }),
    ).rejects.toThrow(/private network/);
    expect(hops).toBe(1);
  });

  it("follows safe redirects and switches POST to GET on 302", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    const seen: { url: string; method: string; hasBody: boolean }[] = [];
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: URL, init: RequestInit) => {
        seen.push({
          url: String(input),
          method: init.method ?? "GET",
          hasBody: init.body !== undefined,
        });
        return n++ === 0
          ? new Response(null, {
              status: 302,
              headers: { location: "http://8.8.4.4/final" },
            })
          : new Response('{"done":true}', {
              status: 200,
              headers: { "content-type": "application/json" },
            });
      }),
    );
    const { context } = await runNode("HTTP_REQUEST", {
      variableName: "r",
      method: "POST",
      endpoint: "http://8.8.8.8/start",
      bodyType: "json",
      body: '{"a":1}',
    });
    expect(seen).toEqual([
      { url: "http://8.8.8.8/start", method: "POST", hasBody: true },
      { url: "http://8.8.4.4/final", method: "GET", hasBody: false },
    ]);
    expect((context.r as { data: unknown }).data).toEqual({ done: true });
  });

  it("gives up after too many redirects", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    stubFetch(
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "http://8.8.8.8/loop" },
        }),
    );
    await expect(
      runNode("HTTP_REQUEST", { endpoint: "http://8.8.8.8/loop" }),
    ).rejects.toThrow(/Too many redirects/);
  });

  it("allows internal addresses when the operator opts in", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "true");
    const calls = stubFetch(() => ({ ok: true }));
    await runNode("HTTP_REQUEST", { endpoint: "http://127.0.0.1:8080/health" });
    expect(calls).toHaveLength(1);
  });
});

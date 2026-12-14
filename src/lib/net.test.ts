import { afterEach, describe, expect, it, vi } from "vitest";

const lookupMock = vi.fn();
vi.mock("node:dns/promises", () => ({
  lookup: (...args: unknown[]) => lookupMock(...args),
}));

import { assertPublicHost, isPrivateIp } from "./net";

afterEach(() => {
  vi.unstubAllEnvs();
  lookupMock.mockReset();
});

describe("isPrivateIp", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.10",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "224.0.0.1",
  ])("%s is private", (ip) => expect(isPrivateIp(ip)).toBe(true));

  it.each([
    "8.8.8.8",
    "93.184.216.34",
    "172.32.0.1",
    "172.15.0.1",
    "2606:4700:4700::1111",
    "::ffff:8.8.8.8",
  ])("%s is public", (ip) => expect(isPrivateIp(ip)).toBe(false));
});

describe("assertPublicHost", () => {
  it("blocks private addresses by default", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    await expect(assertPublicHost("127.0.0.1")).rejects.toThrow(
      /private network/,
    );
    await expect(assertPublicHost("169.254.169.254")).rejects.toThrow(
      /private network/,
    );
    await expect(assertPublicHost("[::1]")).rejects.toThrow(/private network/);
    await expect(assertPublicHost("localhost")).rejects.toThrow(
      /private network/,
    );
    await expect(assertPublicHost("db.internal")).rejects.toThrow(
      /private network/,
    );
  });

  it("blocks hostnames that resolve to a private address, including when only one record is private", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    lookupMock.mockResolvedValue([
      { address: "93.184.216.34" },
      { address: "10.0.0.5" },
    ]);
    await expect(assertPublicHost("rebind.example.com")).rejects.toThrow(
      /private network/,
    );
  });

  it("allows public hosts and public IPs", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    lookupMock.mockResolvedValue([{ address: "93.184.216.34" }]);
    await expect(assertPublicHost("example.com")).resolves.toBeUndefined();
    await expect(assertPublicHost("8.8.8.8")).resolves.toBeUndefined();
  });

  it("reports hosts that cannot be resolved", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "false");
    lookupMock.mockRejectedValue(new Error("ENOTFOUND"));
    await expect(assertPublicHost("nope.example")).rejects.toThrow(
      /could not be resolved/,
    );
  });

  it("can be switched off for self-hosted setups that need internal services", async () => {
    vi.stubEnv("ALLOW_PRIVATE_NETWORK", "true");
    await expect(assertPublicHost("127.0.0.1")).resolves.toBeUndefined();
    expect(lookupMock).not.toHaveBeenCalled();
  });
});

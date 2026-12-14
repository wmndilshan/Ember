import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "@/test/fake-db";
import {
  pruneOldExecutions,
  retentionDays,
  runMaintenance,
} from "../retention";

afterEach(() => vi.unstubAllEnvs());

const DAY = 86_400_000;
const seed = (now: Date) => {
  store.executions.set("old", {
    completedAt: new Date(now.getTime() - 40 * DAY),
  });
  store.executions.set("recent", {
    completedAt: new Date(now.getTime() - 5 * DAY),
  });
  store.executions.set("running", { completedAt: null });
};

describe("execution retention", () => {
  it("removes only finished executions older than the window", async () => {
    const now = new Date("2026-06-01T03:00:00Z");
    seed(now);
    expect(await pruneOldExecutions(now, 30)).toBe(1);
    expect([...store.executions.keys()].sort()).toEqual(["recent", "running"]);
  });

  it("keeps everything when retention is 0", async () => {
    const now = new Date();
    seed(now);
    expect(await pruneOldExecutions(now, 0)).toBe(0);
    expect(store.executions.size).toBe(3);
  });

  it("reads EXECUTION_RETENTION_DAYS and falls back to 30 on bad values", () => {
    vi.stubEnv("EXECUTION_RETENTION_DAYS", "7");
    expect(retentionDays()).toBe(7);
    vi.stubEnv("EXECUTION_RETENTION_DAYS", "abc");
    expect(retentionDays()).toBe(30);
    vi.stubEnv("EXECUTION_RETENTION_DAYS", "-3");
    expect(retentionDays()).toBe(30);
    vi.stubEnv("EXECUTION_RETENTION_DAYS", "0");
    expect(retentionDays()).toBe(0);
  });

  it("runs maintenance only at 03:00 UTC", async () => {
    const at = (iso: string) => new Date(iso);
    seed(at("2026-06-01T12:00:00Z"));
    await runMaintenance(at("2026-06-01T12:00:00Z"));
    expect(store.executions.has("old")).toBe(true);
    await runMaintenance(at("2026-06-01T03:00:00Z"));
    expect(store.executions.has("old")).toBe(false);
  });
});

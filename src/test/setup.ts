import { beforeEach, vi } from "vitest";
import { fakeDb, resetDb } from "./fake-db";

vi.mock("@/lib/db", () => ({ default: fakeDb }));

beforeEach(() => {
  resetDb();
  vi.restoreAllMocks();
});

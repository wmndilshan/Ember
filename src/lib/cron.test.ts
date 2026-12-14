import { describe, expect, it } from "vitest";
import { buildScheduleCron, cronMatches, isValidCron } from "./cron";

const at = (iso: string) => new Date(iso);

describe("cronMatches", () => {
  it.each([
    ["* * * * *", "2026-01-05T10:07:00Z", true],
    ["*/5 * * * *", "2026-01-05T10:10:00Z", true],
    ["*/5 * * * *", "2026-01-05T10:11:00Z", false],
    ["0 9 * * 1-5", "2026-01-05T09:00:00Z", true], // Monday
    ["0 9 * * 1-5", "2026-01-04T09:00:00Z", false], // Sunday
    ["0 0 1 * *", "2026-02-01T00:00:00Z", true],
    ["0 0 13 * 5", "2026-02-13T00:00:00Z", true], // day-of-month OR weekday
    ["0 0 13 * 5", "2026-02-06T00:00:00Z", true],
    ["0 0 * * 7", "2026-01-04T00:00:00Z", true], // 7 = Sunday
    ["15,45 * * * *", "2026-01-05T10:45:00Z", true],
    ["bad", "2026-01-05T10:45:00Z", false],
    ["61 * * * *", "2026-01-05T10:45:00Z", false],
  ])("%s at %s → %s", (expr, when, expected) => {
    expect(cronMatches(expr, at(when))).toBe(expected);
  });

  it("evaluates in the given timezone", () => {
    // 09:00 in Colombo (UTC+5:30) is 03:30 UTC
    expect(
      cronMatches("0 9 * * *", at("2026-01-05T03:30:00Z"), "Asia/Colombo"),
    ).toBe(true);
    expect(
      cronMatches("0 9 * * *", at("2026-01-05T09:00:00Z"), "Asia/Colombo"),
    ).toBe(false);
    expect(cronMatches("0 9 * * *", at("2026-01-05T09:00:00Z"), "UTC")).toBe(
      true,
    );
  });

  it("falls back to UTC for an unknown timezone", () => {
    expect(
      cronMatches("0 9 * * *", at("2026-01-05T09:00:00Z"), "Not/AZone"),
    ).toBe(true);
  });
});

describe("isValidCron", () => {
  it("validates", () => {
    expect(isValidCron("*/5 * * * *")).toBe(true);
    expect(isValidCron("nope")).toBe(false);
    expect(isValidCron("* * * *")).toBe(false);
  });
});

describe("buildScheduleCron", () => {
  it("never fires when unconfigured", () => {
    expect(buildScheduleCron({})).toBeNull();
  });
  it("builds interval expressions", () => {
    expect(buildScheduleCron({ interval: "minutes", everyN: 15 })).toBe(
      "*/15 * * * *",
    );
    expect(
      buildScheduleCron({ interval: "hours", everyN: 2, minute: 30 }),
    ).toBe("30 */2 * * *");
    expect(buildScheduleCron({ interval: "days", time: "07:45" })).toBe(
      "45 7 * * *",
    );
    expect(
      buildScheduleCron({
        interval: "weeks",
        time: "09:00",
        weekdays: "1,3,5",
      }),
    ).toBe("0 9 * * 1,3,5");
    expect(buildScheduleCron({ interval: "custom", cron: " 0 0 * * * " })).toBe(
      "0 0 * * *",
    );
  });
});

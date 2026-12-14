import { describe, expect, it } from "vitest";
import {
  checkPassword,
  isAcceptablePassword,
  passwordStrength,
} from "./password";
import { describeDevice } from "./user-agent";

describe("password rules", () => {
  it("reports each requirement", () => {
    expect(checkPassword("abc").map((c) => c.met)).toEqual([
      false,
      false,
      false,
    ]);
    expect(checkPassword("Abcdefg1").map((c) => c.met)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("accepts only passwords that meet every rule", () => {
    expect(isAcceptablePassword("short1A")).toBe(false);
    expect(isAcceptablePassword("alllowercase1")).toBe(false);
    expect(isAcceptablePassword("NoNumbersHere")).toBe(false);
    expect(isAcceptablePassword("GoodPass123")).toBe(true);
  });
});

describe("passwordStrength", () => {
  it("scores empty as 0 and common patterns low", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("aaaaaaaaaa").score).toBeLessThanOrEqual(1);
    expect(passwordStrength("password123").score).toBeLessThanOrEqual(1);
  });

  it("rewards length and variety", () => {
    expect(passwordStrength("Abcdefg1").score).toBeGreaterThanOrEqual(2);
    expect(passwordStrength("Tr1cky-Horse-Battery-Staple!").score).toBe(4);
    expect(passwordStrength("Tr1cky-Horse-Battery-Staple!").label).toBe(
      "Strong",
    );
  });

  it("never rates a too-short password above Weak", () => {
    expect(passwordStrength("Ab1!").score).toBeLessThanOrEqual(2);
  });
});

describe("describeDevice", () => {
  it.each([
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
      "Chrome on macOS",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gecko/20100101 Firefox/127.0",
      "Firefox on Windows",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1",
      "Safari on iOS",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0) Chrome/126.0 Safari/537.36 Edg/126.0",
      "Edge on Windows",
    ],
    ["curl/8.4.0", "curl"],
    [null, "Unknown device"],
  ])("%s", (ua, expected) => {
    expect(describeDevice(ua as string | null)).toBe(expected);
  });
});

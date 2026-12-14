import { describe, expect, it } from "vitest";
import { describeError } from "../run-workflow";

describe("describeError", () => {
  it("reads Error instances", () => {
    const error = new Error("boom");
    expect(describeError(error)).toEqual({
      message: "boom",
      stack: error.stack,
    });
  });

  it("reads the plain objects Inngest passes to failure handlers", () => {
    expect(
      describeError({ name: "Error", message: "Code: boom", stack: "at x" }),
    ).toEqual({ message: "Code: boom", stack: "at x" });
  });

  it("never produces [object Object]", () => {
    expect(describeError({ code: 42 }).message).toBe('{"code":42}');
    expect(describeError("plain text").message).toBe("plain text");
    expect(describeError(undefined).message).toBe("undefined");
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(describeError(circular).message).not.toBe("[object Object]");
  });
});

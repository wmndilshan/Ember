import { describe, expect, it } from "vitest";
import { evaluateCondition, evaluateConditions } from "../_shared/condition";

describe("evaluateCondition", () => {
  it.each([
    ["a", "equals", "a", true],
    ["a", "notEquals", "b", true],
    ["hello world", "contains", "lo wo", true],
    ["hello", "startsWith", "he", true],
    ["hello", "endsWith", "lo", true],
    ["10", "gt", "9", true], // numeric, not lexicographic
    ["10", "lt", "9", false],
    ["5", "gte", "5", true],
    ["", "isEmpty", "", true],
    ["x", "isNotEmpty", "", true],
    ["true", "isTrue", "", true],
    ["false", "isFalse", "", true],
  ])("%s %s %s → %s", (l, op, r, expected) => {
    expect(evaluateCondition(l, op, r)).toBe(expected);
  });

  it("handles arrays with contains", () => {
    expect(evaluateCondition(["a", "b"], "contains", "b")).toBe(true);
    expect(evaluateCondition([], "isEmpty", "")).toBe(true);
  });
});

describe("evaluateConditions", () => {
  const render = (t?: string) => t ?? "";
  const rows = [
    { left: "1", operator: "equals", right: "1" },
    { left: "1", operator: "equals", right: "2" },
  ];
  it("AND requires all", () =>
    expect(evaluateConditions(rows, "and", render)).toBe(false));
  it("OR requires any", () =>
    expect(evaluateConditions(rows, "or", render)).toBe(true));
  it("no rows is true", () =>
    expect(evaluateConditions([], "and", render)).toBe(true));
});

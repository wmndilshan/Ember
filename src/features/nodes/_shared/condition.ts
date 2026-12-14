import type { FieldOption } from "../types";

export const CONDITION_OPERATORS: FieldOption[] = [
  { label: "equals", value: "equals" },
  { label: "does not equal", value: "notEquals" },
  { label: "contains", value: "contains" },
  { label: "does not contain", value: "notContains" },
  { label: "starts with", value: "startsWith" },
  { label: "ends with", value: "endsWith" },
  { label: "greater than", value: "gt" },
  { label: "greater or equal", value: "gte" },
  { label: "less than", value: "lt" },
  { label: "less or equal", value: "lte" },
  { label: "is empty", value: "isEmpty" },
  { label: "is not empty", value: "isNotEmpty" },
  { label: "is true", value: "isTrue" },
  { label: "is false", value: "isFalse" },
];

/** Operators that don't take a right-hand value. */
export const UNARY_OPERATORS = ["isEmpty", "isNotEmpty", "isTrue", "isFalse"];

const isBlank = (v: unknown) =>
  v === undefined ||
  v === null ||
  v === "" ||
  (Array.isArray(v) && v.length === 0);

const asNumber = (v: unknown) =>
  typeof v === "number" ? v : v === "" || v === null ? Number.NaN : Number(v);

export const evaluateCondition = (
  left: unknown,
  operator: string,
  right: unknown,
): boolean => {
  const l =
    typeof left === "object" && left !== null
      ? JSON.stringify(left)
      : String(left ?? "");
  const r = String(right ?? "");

  switch (operator) {
    case "equals":
      return l === r;
    case "notEquals":
      return l !== r;
    case "contains":
      return Array.isArray(left) ? left.map(String).includes(r) : l.includes(r);
    case "notContains":
      return Array.isArray(left)
        ? !left.map(String).includes(r)
        : !l.includes(r);
    case "startsWith":
      return l.startsWith(r);
    case "endsWith":
      return l.endsWith(r);
    case "gt":
      return asNumber(left) > asNumber(right);
    case "gte":
      return asNumber(left) >= asNumber(right);
    case "lt":
      return asNumber(left) < asNumber(right);
    case "lte":
      return asNumber(left) <= asNumber(right);
    case "isEmpty":
      return isBlank(left);
    case "isNotEmpty":
      return !isBlank(left);
    case "isTrue":
      return left === true || l.toLowerCase() === "true";
    case "isFalse":
      return left === false || l.toLowerCase() === "false";
    default:
      return false;
  }
};

export type ConditionInput = { left: string; operator: string; right: string };

/** Evaluate rows of conditions joined with AND / OR. Empty rows are ignored; no rows ⇒ true. */
export const evaluateConditions = (
  rows: unknown,
  combinator: unknown,
  render: (template: string | undefined) => string,
): boolean => {
  const list = (Array.isArray(rows) ? (rows as ConditionInput[]) : []).filter(
    (r) => r?.left?.trim(),
  );
  if (!list.length) return true;
  const results = list.map((r) =>
    evaluateCondition(render(r.left), r.operator || "equals", render(r.right)),
  );
  return combinator === "or" ? results.some(Boolean) : results.every(Boolean);
};

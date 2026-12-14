import type { KeyValueRow } from "../types";

/** Converts the rows of a `keyvalue` field into an object, rendering keys and values as templates. */
export const rowsToRecord = (
  rows: unknown,
  render: (template: string | undefined) => string,
): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!Array.isArray(rows)) return out;
  for (const row of rows as KeyValueRow[]) {
    const key = render(row?.key).trim();
    if (key) out[key] = render(row?.value);
  }
  return out;
};

export const asBool = (value: unknown) => value === true || value === "true";

export const asList = (value: unknown): string[] =>
  String(value ?? "")
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);

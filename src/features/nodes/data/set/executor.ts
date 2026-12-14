import { createExecutor, fail } from "../../_shared/executor";
import { asBool, rowsToRecord } from "../../_shared/params";

const convert = (value: string): unknown => {
  const trimmed = value.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (
    trimmed !== "" &&
    !Number.isNaN(Number(trimmed)) &&
    /^-?\d+(\.\d+)?$/.test(trimmed)
  )
    return Number(trimmed);
  if (/^[[{]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }
  return value;
};

export const executor = createExecutor<{
  fields?: unknown;
  autoType?: boolean | string;
}>({
  name: "set",
  defaultVariable: "fields",
  run: async ({ data, render }) => {
    const record = rowsToRecord(data.fields, render);
    if (!Object.keys(record).length) fail("Set fields: add at least one field");
    const auto = data.autoType === undefined ? true : asBool(data.autoType);
    return {
      output: Object.fromEntries(
        Object.entries(record).map(([k, v]) => [k, auto ? convert(v) : v]),
      ),
    };
  },
});

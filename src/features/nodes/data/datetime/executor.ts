import { createExecutor, fail } from "../../_shared/executor";

const UNIT_MS = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
  weeks: 604_800_000,
} as const;
type Unit = keyof typeof UNIT_MS;

const parse = (text: string, label: string) => {
  const date = text ? new Date(text) : new Date();
  if (Number.isNaN(date.getTime()))
    fail(`Date & Time: cannot parse ${label} "${text}"`);
  return date;
};

/** Format a date with YYYY MM DD HH mm ss tokens in the given IANA timezone. */
export const formatDate = (date: Date, pattern: string, timeZone = "UTC") => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const values: Record<string, string> = {
    YYYY: get("year"),
    MM: get("month"),
    DD: get("day"),
    HH: get("hour") === "24" ? "00" : get("hour"),
    mm: get("minute"),
    ss: get("second"),
  };
  return pattern.replace(/YYYY|MM|DD|HH|mm|ss/g, (token) => values[token]);
};

export const executor = createExecutor<{
  operation?: "now" | "add" | "subtract" | "diff";
  base?: string;
  amount?: string | number;
  unit?: Unit;
  other?: string;
  timezone?: string;
  format?: string;
}>({
  name: "datetime",
  defaultVariable: "date",
  run: async ({ data, render }) => {
    const date = parse(render(data.base).trim(), "date");
    const unit = data.unit ?? "days";
    if (!UNIT_MS[unit]) fail(`Date & Time: unknown unit "${unit}"`);
    let diff: number | undefined;

    if (data.operation === "add" || data.operation === "subtract") {
      const sign = data.operation === "add" ? 1 : -1;
      date.setTime(
        date.getTime() + sign * (Number(data.amount) || 0) * UNIT_MS[unit],
      );
    } else if (data.operation === "diff") {
      const other = parse(render(data.other).trim(), "comparison date");
      diff = (other.getTime() - date.getTime()) / UNIT_MS[unit];
    }

    const timeZone = data.timezone?.trim() || "UTC";
    let formatted: string;
    try {
      formatted = formatDate(
        date,
        data.format || "YYYY-MM-DD HH:mm:ss",
        timeZone,
      );
    } catch {
      return fail(`Date & Time: unknown timezone "${timeZone}"`);
    }
    const iso = date.toISOString();
    return {
      output: {
        iso,
        date: iso.slice(0, 10),
        time: iso.slice(11, 19),
        unix: Math.floor(date.getTime() / 1000),
        formatted,
        ...(diff !== undefined ? { diff, unit } : {}),
      },
    };
  },
});

/**
 * Minimal 5-field cron matcher (minute hour day-of-month month day-of-week),
 * evaluated in UTC. Supports `*`, lists, ranges and steps.
 */
const RANGES: [number, number][] = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
];

const parseField = (
  field: string,
  [min, max]: [number, number],
): Set<number> | null => {
  const values = new Set<number>();
  for (const part of field.split(",")) {
    const [range, stepText] = part.split("/");
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) return null;

    let start: number;
    let end: number;
    if (range === "*") {
      [start, end] = [min, max];
    } else if (/^\d+$/.test(range)) {
      start = Number(range);
      end = stepText === undefined ? start : max;
    } else if (/^\d+-\d+$/.test(range)) {
      [start, end] = range.split("-").map(Number);
    } else {
      return null;
    }
    if (start < min || end > max || start > end) return null;
    for (let v = start; v <= end; v += step) values.add(v);
  }
  return values;
};

export const isValidCron = (expression: string) => {
  const fields = expression.trim().split(/\s+/);
  return (
    fields.length === 5 &&
    fields.every((f, i) => parseField(f, RANGES[i]) !== null)
  );
};

type DateParts = {
  minute: number;
  hour: number;
  day: number;
  month: number;
  weekday: number;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Calendar fields of `date` as seen in `timeZone` (UTC when omitted or invalid). */
export const getDateParts = (date: Date, timeZone = "UTC"): DateParts => {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
    });
  } catch {
    return getDateParts(date, "UTC");
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    minute: Number(parts.minute),
    hour: Number(parts.hour) % 24,
    day: Number(parts.day),
    month: Number(parts.month),
    weekday: WEEKDAYS.indexOf(parts.weekday),
  };
};

export const cronMatches = (
  expression: string,
  date: Date,
  timeZone?: string,
): boolean => {
  const fields = expression.trim().split(/\s+/);
  if (fields.length !== 5) return false;

  const parsed = fields.map((f, i) => parseField(f, RANGES[i]));
  if (parsed.some((p) => p === null)) return false;
  const [minute, hour, dom, month, dow] = parsed as Set<number>[];
  const t = getDateParts(date, timeZone);

  const domOk = dom.has(t.day);
  const dowOk = dow.has(t.weekday) || (t.weekday === 0 && dow.has(7));
  const domRestricted = fields[2] !== "*";
  const dowRestricted = fields[4] !== "*";
  // Standard cron: when both day fields are restricted, either may match.
  const dayOk =
    domRestricted && dowRestricted ? domOk || dowOk : domOk && dowOk;

  return (
    minute.has(t.minute) && hour.has(t.hour) && month.has(t.month) && dayOk
  );
};

export type ScheduleData = {
  interval?: string;
  everyN?: string | number;
  minute?: string | number;
  time?: string;
  weekdays?: string;
  cron?: string;
};

/** Turn the Schedule node's friendly settings into a 5-field cron expression. */
export const buildScheduleCron = (data: ScheduleData): string | null => {
  // Never-configured schedule nodes must not fire.
  if (!data.interval) return null;
  const n = Math.max(1, Math.floor(Number(data.everyN) || 1));
  const [hh, mm] = String(data.time || "09:00")
    .split(":")
    .map((v) => Number(v));
  const hour = Number.isFinite(hh) ? hh : 9;
  const min = Number.isFinite(mm) ? mm : 0;

  switch (data.interval ?? "minutes") {
    case "minutes":
      return `*/${Math.min(n, 59)} * * * *`;
    case "hours":
      return `${Math.min(Math.max(Number(data.minute) || 0, 0), 59)} */${Math.min(n, 23)} * * *`;
    case "days":
      return `${min} ${hour} * * *`;
    case "weeks":
      return `${min} ${hour} * * ${data.weekdays || "1"}`;
    case "custom":
      return data.cron?.trim() || null;
    default:
      return null;
  }
};

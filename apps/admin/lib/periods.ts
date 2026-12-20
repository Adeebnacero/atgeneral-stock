import { todayInSA } from "@/lib/documents";

export const PERIODS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "year", label: "This year" },
] as const;

export type Period = { key: string; from: string; to: string; label: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function utc(s: string): Date {
  return new Date(`${s}T00:00:00Z`);
}

export function formatDay(s: string): string {
  return utc(s).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * Works out the date range from ?period=…&from=…&to=… (South African dates, both ends included).
 * Defaults to this month. A custom range needs both dates; a reversed one is swapped.
 */
export function resolvePeriod(sp: { period?: string; from?: string; to?: string }): Period {
  const today = todayInSA();
  const t = utc(today);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth();
  if (sp.period === "custom" && ISO.test(sp.from ?? "") && ISO.test(sp.to ?? "")) {
    let [from, to] = [sp.from!, sp.to!];
    if (from > to) [from, to] = [to, from];
    return { key: "custom", from, to, label: from === to ? formatDay(from) : `${formatDay(from)} to ${formatDay(to)}` };
  }
  switch (sp.period) {
    case "today":
      return { key: "today", from: today, to: today, label: "Today" };
    case "week": {
      const dow = (t.getUTCDay() + 6) % 7; // Monday is the first day
      return { key: "week", from: iso(new Date(Date.UTC(y, m, t.getUTCDate() - dow))), to: today, label: "This week" };
    }
    case "last-month": {
      const from = iso(new Date(Date.UTC(y, m - 1, 1)));
      const to = iso(new Date(Date.UTC(y, m, 0)));
      const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });
      return { key: "last-month", from, to, label: name };
    }
    case "year":
      return { key: "year", from: `${y}-01-01`, to: today, label: `${y} so far` };
    default:
      return { key: "month", from: iso(new Date(Date.UTC(y, m, 1))), to: today, label: "This month" };
  }
}

/** Query string for a period, keeping any other params. */
export function periodQuery(p: Period, extra: Record<string, string | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  q.set("period", p.key);
  if (p.key === "custom") {
    q.set("from", p.from);
    q.set("to", p.to);
  }
  return q.toString();
}

/** Days in a range, both ends included. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000) + 1;
}

/** Every day (or month, for long ranges) in a range, so the chart shows quiet days as zero. */
export function buckets(from: string, to: string): { group: "day" | "month"; keys: { key: string; label: string }[] } {
  const keys: { key: string; label: string }[] = [];
  if (daysBetween(from, to) <= 62) {
    for (let d = utc(from); iso(d) <= to; d = new Date(d.getTime() + 86_400_000)) {
      keys.push({ key: iso(d), label: d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", timeZone: "UTC" }) });
    }
    return { group: "day", keys };
  }
  const end = to.slice(0, 7);
  for (let d = utc(from.slice(0, 7) + "-01"); iso(d).slice(0, 7) <= end; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    keys.push({ key: iso(d).slice(0, 7), label: d.toLocaleDateString("en-ZA", { month: "short", year: "2-digit", timeZone: "UTC" }) });
  }
  return { group: "month", keys };
}

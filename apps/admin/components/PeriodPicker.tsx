import Link from "next/link";
import { buttonClass, inputClass } from "@/components/ui";
import { PERIODS, type Period } from "@/lib/periods";

/** Quick period switches plus a custom date range. Keeps the other query params passed in `keep`. */
export function PeriodPicker({ path, period, keep = {} }: { path: string; period: Period; keep?: Record<string, string | undefined> }) {
  const base = (key: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(keep)) if (v) q.set(k, v);
    q.set("period", key);
    return `${path}?${q.toString()}`;
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Period" className="flex flex-wrap gap-1 rounded-lg bg-panel2 p-1">
        {PERIODS.map((p) => (
          <Link
            key={p.key}
            href={base(p.key)}
            aria-current={period.key === p.key ? "page" : undefined}
            className={
              "inline-flex min-h-9 items-center rounded-md px-3 text-sm font-medium " +
              (period.key === p.key ? "bg-accs text-acct" : "text-muted hover:bg-hover hover:text-strong")
            }
          >
            {p.label}
          </Link>
        ))}
      </nav>
      <form action={path} className="flex flex-wrap items-center gap-2">
        {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
        <input type="hidden" name="period" value="custom" />
        <input type="date" name="from" defaultValue={period.from} aria-label="From" required className={inputClass.replace("h-11 w-full", "h-9 w-40")} />
        <span className="text-sm text-faint">to</span>
        <input type="date" name="to" defaultValue={period.to} aria-label="To" required className={inputClass.replace("h-11 w-full", "h-9 w-40")} />
        <button className={buttonClass.secondary + " min-h-9"}>Show</button>
      </form>
    </div>
  );
}

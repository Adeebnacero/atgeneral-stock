import { rand } from "@/lib/money";

export type BarPoint = { key: string; label: string; values: (number | null)[] };
export type BarSeries = { name: string; color: string };

function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `R${(v / 1_000_000).toFixed(1)}m`;
  if (a >= 1_000) return `R${(v / 1_000).toFixed(a >= 10_000 ? 0 : 1)}k`;
  return `R${Math.round(v)}`;
}

/**
 * Grouped bars in Rand on one axis, with a hover/focus tooltip per group and a table view underneath.
 * Handles negative values (a loss) by drawing below the zero line.
 */
export function BarChart({ points, series, title }: { points: BarPoint[]; series: BarSeries[]; title: string }) {
  const all = points.flatMap((p) => p.values.filter((v): v is number => v !== null));
  const max = Math.max(0, ...all);
  const min = Math.min(0, ...all);
  const span = max - min || 1;
  const zero = (max / span) * 100; // % from the top where the zero line sits
  const labelEvery = Math.max(1, Math.ceil(points.length / 10));

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="sr-only">{title}</figcaption>
      {series.length > 1 ? (
        <div className="flex flex-wrap gap-4 text-xs text-muted">
          {series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex gap-2">
        <div className="relative flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[11px] text-faint" aria-hidden="true">
          <span>{compact(max)}</span>
          {min < 0 ? <span className="absolute right-0 -translate-y-1/2" style={{ top: `${zero}%` }}>R0</span> : null}
          <span>{min >= 0 ? "R0" : 100 - zero > 14 ? compact(min) : ""}</span>
        </div>
        <div className="relative h-48 flex-1">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 border-t border-dashed border-line" />
          <div aria-hidden="true" className="absolute inset-x-0 border-t border-line2" style={{ top: `${zero}%` }} />
          <div className="absolute inset-0 flex items-stretch">
            {points.map((p) => (
              <div key={p.key} tabIndex={0} aria-label={`${p.label}: ${series.map((s, i) => `${s.name} ${rand(p.values[i])}`).join(", ")}`}
                className="group relative flex flex-1 justify-center gap-[2px] rounded-sm px-[1px] outline-none hover:bg-hover focus-visible:bg-hover">
                {p.values.map((v, i) => {
                  const val = v ?? 0;
                  const h = (Math.abs(val) / span) * 100;
                  return (
                    <div key={i} className="relative h-full max-w-5 flex-1">
                      {val !== 0 ? (
                        <div
                          className={"absolute inset-x-0 " + (val > 0 ? "rounded-t-[4px]" : "rounded-b-[4px]")}
                          style={{
                            background: series[i]?.color,
                            height: `${Math.max(h, 0.8)}%`,
                            ...(val > 0 ? { bottom: `${100 - zero}%` } : { top: `${zero}%` }),
                          }}
                        />
                      ) : null}
                    </div>
                  );
                })}
                <div role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1 hidden min-w-36 rounded-lg border border-line2 bg-panel2 px-3 py-2 text-xs shadow-lg group-hover:block group-focus-visible:block">
                  <p className="mb-1 font-semibold text-strong">{p.label}</p>
                  {series.map((s, i) => (
                    <p key={s.name} className="flex items-center justify-between gap-3 text-fg2">
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                        {s.name}
                      </span>
                      <span className="font-semibold">{rand(p.values[i])}</span>
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-14 flex text-[11px] text-faint" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.key} className="flex-1 truncate text-center">{i % labelEvery === 0 ? p.label : ""}</span>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-medium text-muted hover:text-strong">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-faint">
                <th className="py-1.5 pr-3">When</th>
                {series.map((s) => <th key={s.name} className="py-1.5 pr-3 text-right">{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.key} className="border-b border-line last:border-b-0">
                  <td className="py-1.5 pr-3 text-muted">{p.label}</td>
                  {p.values.map((v, i) => <td key={i} className="py-1.5 pr-3 text-right">{rand(v)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

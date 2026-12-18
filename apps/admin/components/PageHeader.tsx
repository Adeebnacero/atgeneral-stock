export function PageHeader({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-[32px] leading-tight font-bold text-strong">{title}</h1>
        {intro ? <p className="mt-1.5 max-w-2xl text-sm text-faint">{intro}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function ComingSoon({ phase, items }: { phase: string; items: string[] }) {
  return (
    <section className="rounded-xl border border-line bg-panel p-6">
      <span className="inline-block rounded-full bg-accs px-2.5 py-1 text-xs font-semibold text-acct">{phase}</span>
      <ul className="mt-4 flex flex-col gap-2.5 text-sm text-fg2">
        {items.map((i) => (
          <li key={i} className="flex gap-2.5">
            <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            {i}
          </li>
        ))}
      </ul>
    </section>
  );
}

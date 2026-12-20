import Link from "next/link";

export const inputClass =
  "h-11 w-full rounded-lg border border-line2 bg-panel2 px-3.5 text-sm text-strong outline-none placeholder:text-faint focus:border-accent disabled:opacity-60";

export const buttonClass = {
  primary:
    "inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-4 text-sm font-semibold text-[#0b0c0d] transition hover:brightness-110 disabled:opacity-60",
  secondary:
    "inline-flex min-h-11 items-center justify-center rounded-lg bg-btn px-4 text-sm font-semibold text-strong transition hover:bg-btnh disabled:opacity-60",
  danger:
    "inline-flex min-h-11 items-center justify-center rounded-lg bg-outb px-4 text-sm font-semibold text-neg transition hover:brightness-110 disabled:opacity-60",
  link: "text-sm font-medium text-acct hover:underline",
};

export function Panel({ title, intro, children, actions }: {
  title?: string; intro?: string; children: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-5 sm:p-6">
      {title || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {title ? <h2 className="font-display text-lg font-semibold text-strong">{title}</h2> : null}
            {intro ? <p className="mt-1 text-sm text-muted">{intro}</p> : null}
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Field({ label, htmlFor, hint, error, children }: {
  label: string; htmlFor: string; hint?: React.ReactNode; error?: string; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-fg2">{label}</label>
      {children}
      {error ? <p className="text-xs text-neg">{error}</p> : hint ? <p className="text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "accent" | "warn" | "import"; children: React.ReactNode }) {
  const tones = {
    neutral: "bg-btn text-muted",
    accent: "bg-accs text-acct",
    warn: "bg-lowb text-warn",
    import: "bg-[var(--atg-impb)] text-[var(--atg-impt)]",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tones[tone]}`}>{children}</span>;
}

export function FormMessage({ error, saved }: { error?: string; saved?: boolean | string }) {
  if (error) return <p role="alert" className="rounded-lg bg-outb px-3 py-2 text-sm text-neg">{error}</p>;
  if (saved) return <p role="status" className="rounded-lg bg-accs px-3 py-2 text-sm text-acct">{typeof saved === "string" ? saved : "Saved."}</p>;
  return null;
}

export function EmptyState({ title, children, href, cta }: { title: string; children?: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line2 p-6">
      <p className="font-semibold text-strong">{title}</p>
      {children ? <div className="text-sm text-muted">{children}</div> : null}
      {href && cta ? <Link href={href} className={buttonClass.primary}>{cta}</Link> : null}
    </div>
  );
}

export function pct(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return `${Number(v).toLocaleString("en-ZA", { maximumFractionDigits: 2 })}%`;
}

/** A headline figure with a label and an optional line underneath. */
export function Stat({ label, value, note, tone = "strong", href, cta }: {
  label: string; value: React.ReactNode; note?: React.ReactNode; tone?: "strong" | "warn" | "neg"; href?: string; cta?: string;
}) {
  const tones = { strong: "text-strong", warn: "text-warn", neg: "text-neg" };
  return (
    <section className="flex flex-col gap-1 rounded-xl border border-line bg-panel p-5">
      <p className="text-xs font-semibold tracking-wide text-faint uppercase">{label}</p>
      <p className={`font-display text-3xl font-bold ${tones[tone]}`}>{value}</p>
      {note ? <p className="text-xs text-faint">{note}</p> : null}
      {href && cta ? <Link href={href} className="text-xs text-acct hover:underline">{cta}</Link> : null}
    </section>
  );
}

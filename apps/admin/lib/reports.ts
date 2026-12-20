import "server-only";
import { todayInSA } from "@/lib/documents";
import type { Period } from "@/lib/periods";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const VIEWS = {
  sales: "Sales",
  stock: "Stock value",
  adjustments: "Adjustments & write-offs",
  unpaid: "Unpaid invoices",
} as const;
export type View = keyof typeof VIEWS;

export const SALES_GROUPS = { day: "Day", month: "Month", product: "Product", category: "Category", channel: "Where sold", customer: "Customer" } as const;
export const STOCK_GROUPS = { category: "Category", partner: "Stock partner" } as const;

export type Kind = "text" | "money" | "int" | "pct" | "date";
export type Column = { key: string; label: string; kind: Kind };
export type Cell = string | number | null;
export type Row = { cells: Record<string, Cell>; href?: string };
export type Report = {
  view: View; title: string; group?: string; usesPeriod: boolean; columns: Column[]; rows: Row[];
  totals?: Record<string, Cell>; summary?: { label: string; value: Cell; kind: Kind }[]; note?: string; error?: string;
};

export function parseView(v: string | undefined): View {
  return v && v in VIEWS ? (v as View) : "sales";
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const sum = (rows: Row[], key: string): number | null => {
  const vals = rows.map((r) => r.cells[key]).filter((v): v is number => typeof v === "number");
  return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null;
};
const margin = (profit: number | null, revenue: number | null) =>
  profit === null || !revenue ? null : Math.round((profit / revenue) * 1000) / 10;

/** Loads one report. Cost and profit columns appear only for the owner and managers (the database enforces it too). */
export async function loadReport(supabase: Client, view: View, period: Period, group?: string): Promise<Report> {
  const { data: canSeeCost } = await supabase.rpc("can_see_cost");
  const cost = canSeeCost === true;

  if (view === "sales") {
    const g = group && group in SALES_GROUPS ? group : "day";
    const { data, error } = await supabase.rpc("report_sales", { p_from: period.from, p_to: period.to, p_group: g });
    const rows: Row[] = (data ?? []).map((r) => ({
      cells: {
        label: r.label, sales: r.sales, qty: r.qty, revenue: num(r.revenue),
        ...(cost ? { cost: num(r.cost), profit: num(r.profit), margin: margin(num(r.profit), num(r.revenue)) } : {}),
      },
      href: g === "product" ? `/products/${r.key}` : undefined,
    }));
    const columns: Column[] = [
      { key: "label", label: SALES_GROUPS[g as keyof typeof SALES_GROUPS], kind: "text" },
      { key: "sales", label: "Sales", kind: "int" },
      { key: "qty", label: "Items", kind: "int" },
      { key: "revenue", label: "Sales value", kind: "money" },
      ...(cost ? [
        { key: "cost", label: "Cost", kind: "money" as Kind },
        { key: "profit", label: "Profit", kind: "money" as Kind },
        { key: "margin", label: "Margin", kind: "pct" as Kind },
      ] : []),
    ];
    const revenue = sum(rows, "revenue");
    const profit = cost ? sum(rows, "profit") : null;
    // A sale with lines in two categories is counted under both, so the total of the sales column isn't shown.
    const totals: Record<string, Cell> = {
      label: "Total", qty: sum(rows, "qty"), revenue,
      ...(cost ? { cost: sum(rows, "cost"), profit, margin: margin(profit, revenue) } : {}),
    };
    return {
      view, title: `Sales by ${SALES_GROUPS[g as keyof typeof SALES_GROUPS].toLowerCase()}`, group: g, usesPeriod: true,
      columns, rows, totals, error: error?.message,
      note: "Recorded sales only, including invoices recorded as a sale. Reversed sales are left out.",
    };
  }

  if (view === "stock") {
    const g = group && group in STOCK_GROUPS ? group : "category";
    const { data, error } = await supabase.rpc("report_stock_value", { p_group: g });
    const rows: Row[] = (data ?? []).map((r) => ({
      cells: {
        label: r.label, products: r.products, units: r.units,
        ...(cost ? { value_cost: num(r.value_cost) } : {}),
        value_sell: num(r.value_sell), unpriced_units: r.unpriced_units,
      },
    }));
    const columns: Column[] = [
      { key: "label", label: STOCK_GROUPS[g as keyof typeof STOCK_GROUPS], kind: "text" },
      { key: "products", label: "Products", kind: "int" },
      { key: "units", label: "Units", kind: "int" },
      ...(cost ? [{ key: "value_cost", label: "Value at cost", kind: "money" as Kind }] : []),
      { key: "value_sell", label: "Value at selling price", kind: "money" },
      { key: "unpriced_units", label: "Units without a price", kind: "int" },
    ];
    return {
      view, title: `Stock value by ${STOCK_GROUPS[g as keyof typeof STOCK_GROUPS].toLowerCase()}`, group: g, usesPeriod: false,
      columns, rows, error: error?.message,
      totals: {
        label: "Total", products: sum(rows, "products"), units: sum(rows, "units"),
        ...(cost ? { value_cost: sum(rows, "value_cost") } : {}),
        value_sell: sum(rows, "value_sell"), unpriced_units: sum(rows, "unpriced_units"),
      },
      note: g === "partner"
        ? "Stock on hand today. Each product counts under its preferred stock partner."
        : "Stock on hand today.",
    };
  }

  if (view === "adjustments") {
    const { data, error } = await supabase.rpc("report_adjustments", { p_from: period.from, p_to: period.to });
    const rows: Row[] = (data ?? []).map((r) => ({
      cells: {
        adjusted_on: r.adjusted_on, product: r.product_name, sku: r.sku, reason: r.reason_name, qty: r.qty,
        ...(cost ? { value: num(r.value) } : {}), note: r.note,
      },
      href: `/products/${r.product_id}`,
    }));
    const outs = (data ?? []).filter((r) => r.direction === "out");
    const ins = (data ?? []).filter((r) => r.direction === "in");
    const summary: Report["summary"] = [
      { label: "Units written off", value: -outs.reduce((a, r) => a + r.qty, 0), kind: "int" },
      ...(cost ? [{ label: "Value written off", value: -outs.reduce((a, r) => a + Number(r.value ?? 0), 0), kind: "money" as Kind }] : []),
      { label: "Units added back", value: ins.reduce((a, r) => a + r.qty, 0), kind: "int" },
    ];
    return {
      view, title: "Adjustments & write-offs", usesPeriod: true, error: error?.message, summary, rows,
      columns: [
        { key: "adjusted_on", label: "Date", kind: "date" },
        { key: "product", label: "Product", kind: "text" },
        { key: "sku", label: "SKU", kind: "text" },
        { key: "reason", label: "Reason", kind: "text" },
        { key: "qty", label: "Units", kind: "int" },
        ...(cost ? [{ key: "value", label: "Value at cost", kind: "money" as Kind }] : []),
        { key: "note", label: "Note", kind: "text" },
      ],
      note: "Stock takes are listed on the stock take itself, not here.",
    };
  }

  // Unpaid invoices: issued and not yet paid, by how overdue they are. Not tied to the period.
  const today = todayInSA();
  const { data, error } = await supabase.from("document_list")
    .select("id, number, bill_to_name, issue_date, due_date, total")
    .eq("kind", "invoice").eq("status", "issued").order("due_date", { ascending: true, nullsFirst: false });
  const bucketOf = (days: number) => (days <= 0 ? "Not due yet" : days <= 30 ? "1–30 days" : days <= 60 ? "31–60 days" : days <= 90 ? "61–90 days" : "Over 90 days");
  const BUCKETS = ["Not due yet", "1–30 days", "31–60 days", "61–90 days", "Over 90 days"];
  const rows: Row[] = (data ?? []).map((d) => {
    const days = d.due_date ? Math.round((Date.parse(today) - Date.parse(d.due_date)) / 86_400_000) : 0;
    return {
      cells: {
        number: d.number, customer: d.bill_to_name ?? "No customer", issue_date: d.issue_date, due_date: d.due_date,
        days_overdue: days > 0 ? days : 0, bucket: bucketOf(days), total: num(d.total),
      },
      href: `/invoices/${d.id}`,
    };
  });
  return {
    view, title: "Unpaid invoices", usesPeriod: false, error: error?.message, rows,
    columns: [
      { key: "number", label: "Invoice", kind: "text" },
      { key: "customer", label: "Customer", kind: "text" },
      { key: "issue_date", label: "Issued", kind: "date" },
      { key: "due_date", label: "Due", kind: "date" },
      { key: "days_overdue", label: "Days overdue", kind: "int" },
      { key: "bucket", label: "Overdue by", kind: "text" },
      { key: "total", label: "Amount", kind: "money" },
    ],
    totals: { number: "Total", total: sum(rows, "total") },
    summary: BUCKETS.map((b) => ({
      label: b, kind: "money" as Kind,
      value: rows.filter((r) => r.cells.bucket === b).reduce((a, r) => a + Number(r.cells.total ?? 0), 0),
    })),
    note: "Issued invoices that aren't marked paid, as of today.",
  };
}

/** The report as CSV (Excel opens it). Numbers are plain so Excel can add them up. */
export function toCsv(r: Report): string {
  const esc = (v: Cell) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    // Leading = + - @ would run as a formula in Excel.
    const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [r.columns.map((c) => esc(c.label)).join(",")];
  for (const row of r.rows) lines.push(r.columns.map((c) => esc(row.cells[c.key] ?? null)).join(","));
  if (r.totals) lines.push(r.columns.map((c) => esc(r.totals![c.key] ?? null)).join(","));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState, Panel, pct } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { CategoryForm, type CategoryOption } from "./CategoryForm";
import { DeleteCategory } from "./DeleteCategory";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ edit?: string; parent?: string }> }) {
  const { edit, parent } = await searchParams;
  const supabase = await createClient();
  const [{ data: tree }, { data: products }] = await Promise.all([
    supabase.from("category_tree").select("*").order("sort_key"),
    supabase.from("products").select("category_id"),
  ]);

  const rows = tree ?? [];
  const byId = new Map(rows.map((r) => [r.id!, r]));
  const productCount = new Map<string, number>();
  for (const p of products ?? []) productCount.set(p.category_id, (productCount.get(p.category_id) ?? 0) + 1);
  const childCount = new Map<string, number>();
  for (const r of rows) if (r.parent_id) childCount.set(r.parent_id, (childCount.get(r.parent_id) ?? 0) + 1);

  const options: CategoryOption[] = rows.map((r) => ({
    id: r.id!, path: r.path!, depth: r.depth!, ancestorIds: r.ancestor_ids ?? [],
    effectiveMarkup: r.effective_markup_pct, effectiveDuty: r.effective_duty_pct,
  }));
  const editing = edit ? byId.get(edit) : undefined;

  return (
    <>
      <PageHeader
        title="Categories"
        intro="Group your products, up to three levels deep. Each category sets the markup and customs duty its products use; sub-categories use their parent's unless you change them."
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel>
          {rows.length === 0 ? (
            <EmptyState title="No categories yet">
              Start with your main groups, such as Electronics or Accessories, using the form. Then add sub-categories under them.
            </EmptyState>
          ) : (
            <div className="-mx-5 overflow-x-auto sm:-mx-6">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs font-semibold tracking-wide text-faint uppercase">
                    <th className="px-5 py-2.5 sm:px-6">Category</th>
                    <th className="px-3 py-2.5 text-right">Markup</th>
                    <th className="px-3 py-2.5 text-right">Duty</th>
                    <th className="px-3 py-2.5 text-right">Products</th>
                    <th className="px-5 py-2.5 sm:px-6"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const parentRow = r.parent_id ? byId.get(r.parent_id) : undefined;
                    const products = productCount.get(r.id!) ?? 0;
                    const children = childCount.get(r.id!) ?? 0;
                    const blocked = products
                      ? `Has ${products} product${products === 1 ? "" : "s"}`
                      : children
                        ? `Has ${children} sub-categor${children === 1 ? "y" : "ies"}`
                        : undefined;
                    return (
                      <tr key={r.id} className={"border-b border-line last:border-b-0 " + (edit === r.id ? "bg-sel" : "")}>
                        <td className="px-5 py-3 sm:px-6">
                          <span className="flex items-center gap-2" style={{ paddingLeft: `${(r.depth! - 1) * 22}px` }}>
                            {r.depth! > 1 ? <span aria-hidden="true" className="text-faint">└</span> : null}
                            <span className={r.depth === 1 ? "font-semibold text-strong" : "text-fg"}>{r.name}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          {r.markup_pct !== null ? (
                            <span className="font-semibold text-strong">{pct(r.markup_pct)}</span>
                          ) : (
                            <span className="text-faint" title={`Uses ${parentRow?.name ?? "parent"}'s markup`}>{pct(r.effective_markup_pct)} ↑</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          {r.default_duty_pct !== null ? (
                            <span className="text-fg">{pct(r.default_duty_pct)}</span>
                          ) : (
                            <span className="text-faint">{pct(r.effective_duty_pct)}{r.parent_id ? " ↑" : ""}</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {products ? <Link className="text-acct hover:underline" href={`/products?category=${r.id}`}>{products}</Link> : <span className="text-faint">0</span>}
                        </td>
                        <td className="px-5 py-3 sm:px-6">
                          <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                            <Link href={`/categories?edit=${r.id}`} className="min-h-11 content-center text-sm font-medium text-acct hover:underline">Edit</Link>
                            {r.depth! < 3 ? (
                              <Link href={`/categories?parent=${r.id}`} className="min-h-11 content-center text-sm font-medium text-muted hover:text-strong">+ Sub-category</Link>
                            ) : null}
                            <DeleteCategory id={r.id!} name={r.name!} blockedReason={blocked} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="px-5 pt-3 text-xs text-faint sm:px-6">↑ means the value comes from the parent category.</p>
            </div>
          )}
        </Panel>

        <div className="lg:sticky lg:top-6">
          <CategoryForm
            key={editing?.id ?? `new-${parent ?? ""}`}
            options={options}
            initial={
              editing
                ? {
                    id: editing.id!, name: editing.name!, parent_id: editing.parent_id,
                    markup_pct: editing.markup_pct, default_duty_pct: editing.default_duty_pct,
                    hasChildrenDepth: maxDepthBelow(rows, editing.id!),
                  }
                : { parent_id: parent && byId.has(parent) ? parent : null, hasChildrenDepth: 0 }
            }
          />
        </div>
      </div>
    </>
  );
}

/** How many levels sit below a category, so it isn't moved somewhere that makes the tree too deep. */
function maxDepthBelow(rows: { id: string | null; ancestor_ids: string[] | null; depth: number | null }[], id: string): number {
  const me = rows.find((r) => r.id === id);
  if (!me) return 0;
  let max = 0;
  for (const r of rows) if (r.ancestor_ids?.includes(id) && r.id !== id) max = Math.max(max, r.depth! - me.depth!);
  return max;
}

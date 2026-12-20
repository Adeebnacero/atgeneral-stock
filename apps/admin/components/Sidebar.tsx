"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/reports", label: "Reports" },
  { href: "/sales", label: "Sales" },
  { href: "/invoices", label: "Invoices & quotes" },
  { href: "/customers", label: "Customers" },
  { href: "/products", label: "Products" },
  { href: "/categories", label: "Categories" },
  { href: "/partners", label: "Stock partners" },
  { href: "/shipments", label: "Shipments" },
  { href: "/stock", label: "Stock on hand" },
  { href: "/cost", label: "Cost & import" },
  { href: "/pricing", label: "Pricing" },
  { href: "/settings", label: "Settings" },
];

export function Sidebar({ name, role }: { name: string; role: string }) {
  const path = usePathname();
  return (
    <aside className="flex flex-col gap-6 border-b border-line0 bg-panel2 px-4 py-5 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:gap-7 md:border-r md:border-b-0 md:py-6">
      <Link href="/" className="flex items-center gap-3 px-1.5">
        <Image src="/logo.png" alt="" width={40} height={40} priority />
        <span className="flex flex-col">
          <span className="font-display text-[15px] font-bold tracking-[0.08em] text-strong">ATGENERAL</span>
          <span className="text-xs text-faint">Stock management</span>
        </span>
      </Link>
      <nav aria-label="Sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 md:flex-col md:overflow-visible">
        {NAV.map((item) => {
          const active = item.href === "/" ? path === "/" : path.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={
                "flex min-h-11 shrink-0 items-center rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition " +
                (active
                  ? "bg-accs text-acct shadow-[inset_3px_0_0_var(--atg-accent)]"
                  : "text-muted hover:bg-hover hover:text-strong")
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto hidden flex-col gap-3 rounded-xl border border-line bg-panel p-3.5 md:flex">
        <div className="flex flex-col">
          <span className="truncate text-sm font-semibold text-strong">{name}</span>
          <span className="text-xs capitalize text-faint">{role}</span>
        </div>
        <form action="/auth/signout" method="post">
          <button type="submit" className="min-h-9 text-sm font-medium text-muted hover:text-strong">
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}

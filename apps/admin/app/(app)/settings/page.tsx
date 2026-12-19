import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import { parseTheme } from "@/lib/theme";
import { emailConfigured } from "@/lib/email";
import { BusinessForm } from "./BusinessForm";
import { ListEditor } from "./ListEditor";
import { ThemePicker } from "./ThemePicker";

export const metadata: Metadata = { title: "Settings" };

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-4 border-t border-line py-3.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-strong">{value}</span>
    </div>
  );
}

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: prefs }, { data: settings }, { data: profile }, { data: business }, { data: channels }, { data: reasons }] = await Promise.all([
    supabase.from("user_preferences").select("theme").eq("user_id", user!.id).maybeSingle(),
    supabase.from("current_business_settings").select("*").maybeSingle(),
    supabase.from("profiles").select("full_name, role").eq("user_id", user!.id).maybeSingle(),
    supabase.from("business_profile").select("*").maybeSingle(),
    supabase.from("sales_channels").select("id, name, active").order("sort_order").order("name"),
    supabase.from("adjustment_reasons").select("id, name, active, direction").order("sort_order").order("name"),
  ]);

  return (
    <>
      <PageHeader title="Settings" intro="How the system looks and how ATGeneral prices stock." />
      <div className="flex max-w-[900px] flex-col gap-5">
        <section className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-strong">Appearance</h2>
            <p className="mt-1 text-sm text-muted">Choose a theme. It&apos;s remembered for your login on every device.</p>
          </div>
          <ThemePicker initial={parseTheme(prefs?.theme)} />
        </section>

        {business ? (
          <section id="business" className="flex flex-col gap-4 rounded-xl border border-line bg-panel p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-strong">Business details</h2>
              <p className="mt-1 text-sm text-muted">Shown on your invoices and quotes.</p>
            </div>
            <BusinessForm key={business.updated_at} profile={business} />
            <div id="email" className="rounded-lg border border-line p-4 text-sm">
              <h3 className="font-display text-base font-semibold text-strong">Sending invoices by email</h3>
              {emailConfigured() ? (
                <p className="mt-1 text-muted">Email is switched on. Invoices and quotes are sent from your mailbox.</p>
              ) : (
                <div className="mt-1 flex flex-col gap-2 text-muted">
                  <p>Email is off for now. You can still download any invoice or quote as a PDF. To switch email on:</p>
                  <ol className="list-decimal pl-5">
                    <li>Turn on 2-step verification for atgeneralinfo@gmail.com, then create an app password at myaccount.google.com/apppasswords.</li>
                    <li>In Vercel, open the atgeneral-stock project, then Settings → Environment Variables, and add:
                      <code className="mt-1 block whitespace-pre font-mono text-xs text-strong">{"SMTP_HOST = smtp.gmail.com\nSMTP_PORT = 465\nSMTP_USER = atgeneralinfo@gmail.com\nSMTP_PASS = (the app password)"}</code>
                    </li>
                    <li>Redeploy the latest deployment so the settings take effect.</li>
                  </ol>
                </div>
              )}
            </div>
          </section>
        ) : null}

        <section id="lists" className="grid gap-6 rounded-xl border border-line bg-panel p-6 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-strong">Where you sell</h2>
              <p className="mt-1 text-sm text-muted">Tag each sale so reports can split them out. Hidden ones stay on past sales.</p>
            </div>
            <ListEditor table="sales_channels" items={channels ?? []} label="place" />
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-strong">Adjustment reasons</h2>
              <p className="mt-1 text-sm text-muted">Each reason either takes stock off or adds it back.</p>
            </div>
            <ListEditor table="adjustment_reasons" items={reasons ?? []} label="reason" />
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-line bg-panel p-6">
          <h2 className="mb-2 font-display text-lg font-semibold text-strong">Business defaults</h2>
          <Row label="Currency" value={settings?.base_currency === "ZAR" ? "South African Rand (ZAR)" : settings?.base_currency ?? "—"} />
          <Row
            label="VAT status"
            value={settings?.vat_registered ? "VAT-registered · import VAT claimable" : "Not VAT-registered · import VAT counted as cost"}
          />
          <Row label="Pricing method" value="Markup per category" />
          <Row label="Price rounding" value={settings?.rounding_rule === "x9.99" ? "Up to the next R x9.99" : "No rounding"} />
          <Row label="Minimum margin warning" value={settings?.min_margin_pct != null ? `${Number(settings.min_margin_pct)}%` : "—"} />
        </section>

        <section className="flex flex-col rounded-xl border border-line bg-panel p-6">
          <h2 className="mb-2 font-display text-lg font-semibold text-strong">Your account</h2>
          <Row label="Name" value={profile?.full_name ?? "—"} />
          <Row label="Email" value={user?.email ?? "—"} />
          <Row label="Role" value={profile?.role ? profile.role[0]!.toUpperCase() + profile.role.slice(1) : "—"} />
          <form action="/auth/signout" method="post" className="border-t border-line pt-4">
            <button type="submit" className="min-h-11 rounded-lg bg-btn px-4 text-sm font-semibold text-strong hover:bg-btnh">
              Sign out
            </button>
          </form>
        </section>
      </div>
    </>
  );
}

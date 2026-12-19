import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Tables } from "@atg/db";
import { LOGO_DATA_URI } from "../logoData";

const GREEN = "#7ac231";
const INK = "#111214";
const MUTED = "#5d6268";
const LINE = "#e3e5e0";

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 44, fontSize: 9.5, color: INK, fontFamily: "Helvetica", lineHeight: 1.35 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 54, height: 54 },
  bizName: { fontSize: 14, fontFamily: "Helvetica-Bold", letterSpacing: 1 },
  small: { fontSize: 8.5, color: MUTED },
  titleBox: { alignItems: "flex-end" },
  title: { fontSize: 24, lineHeight: 1.2, fontFamily: "Helvetica-Bold", letterSpacing: 2 },
  number: { fontSize: 11, marginTop: 6 },
  bar: { height: 3, backgroundColor: GREEN, marginTop: 16, marginBottom: 18, width: 60 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 24 },
  block: { flex: 1 },
  label: { fontSize: 7.5, color: MUTED, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 3, fontFamily: "Helvetica-Bold" },
  strong: { fontFamily: "Helvetica-Bold" },
  meta: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  table: { marginTop: 22 },
  th: { flexDirection: "row", borderBottomWidth: 1.2, borderBottomColor: INK, paddingBottom: 5, fontSize: 7.5, fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.6, color: MUTED },
  tr: { flexDirection: "row", borderBottomWidth: 0.6, borderBottomColor: LINE, paddingVertical: 6 },
  cDesc: { flex: 1, paddingRight: 8 },
  cQty: { width: 50, textAlign: "right" },
  cPrice: { width: 80, textAlign: "right" },
  cAmt: { width: 86, textAlign: "right" },
  totals: { marginTop: 10, marginLeft: "auto", width: 220 },
  totRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  grand: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1.2, borderTopColor: INK, marginTop: 4, paddingTop: 6 },
  grandText: { fontSize: 12, fontFamily: "Helvetica-Bold" },
  section: { marginTop: 22 },
  bank: { marginTop: 22, padding: 10, backgroundColor: "#f4f5f2", borderLeftWidth: 3, borderLeftColor: GREEN },
  footer: { position: "absolute", bottom: 28, left: 44, right: 44, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: MUTED, borderTopWidth: 0.6, borderTopColor: LINE, paddingTop: 6 },
  stamp: { position: "absolute", top: 300, left: 120, fontSize: 72, fontFamily: "Helvetica-Bold", opacity: 0.08, transform: "rotate(-24deg)", letterSpacing: 6 },
});

const r = (v: number | null | undefined) => {
  const n = Number(v ?? 0);
  const neg = n < 0;
  const [whole, frac] = Math.abs(n).toFixed(2).split(".");
  return `${neg ? "-" : ""}R ${whole!.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}.${frac}`;
};
const q = (v: number) => (Number.isInteger(Number(v)) ? String(Number(v)) : Number(v).toFixed(2));
const d = (v: string | null) => (v ? new Date(v + "T00:00:00").toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" }) : "");

export type PdfInput = {
  doc: Tables<"documents">;
  lines: Tables<"document_lines">[];
  biz: Tables<"business_profile"> | null;
};

export function DocumentPdf({ doc, lines, biz }: PdfInput) {
  const isQuote = doc.kind === "quote";
  const subtotal = lines.reduce((a, l) => a + Number(l.line_total), 0);
  const total = subtotal - Number(doc.discount) + Number(doc.delivery);
  const stamp = doc.status === "draft" ? "DRAFT" : doc.status === "paid" ? "PAID" : doc.status === "cancelled" ? "CANCELLED" : null;
  const bank = biz && (biz.bank_name || biz.bank_account_no);
  const title = isQuote ? "QUOTE" : "INVOICE";

  return (
    <Document title={`${doc.number ?? "Draft"} ${biz?.trading_name ?? ""}`} author={biz?.trading_name ?? "ATGeneral"} creator="ATGeneral stock system">
      <Page size="A4" style={s.page}>
        {stamp ? <Text style={s.stamp} fixed>{stamp}</Text> : null}

        <View style={s.header}>
          <View style={s.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image has no alt */}
            <Image src={LOGO_DATA_URI} style={s.logo} />
            <View>
              <Text style={s.bizName}>{(biz?.trading_name ?? "ATGeneral").toUpperCase()}</Text>
              {biz?.legal_name ? <Text style={s.small}>{biz.legal_name}</Text> : null}
              {biz?.registration_no ? <Text style={s.small}>Reg. no. {biz.registration_no}</Text> : null}
            </View>
          </View>
          <View style={s.titleBox}>
            <Text style={s.title}>{title}</Text>
            <Text style={s.number}>{doc.number ?? "Draft"}</Text>
          </View>
        </View>
        <View style={s.bar} />

        <View style={s.row}>
          <View style={s.block}>
            <Text style={s.label}>From</Text>
            <Text style={s.strong}>{biz?.trading_name ?? "ATGeneral"}</Text>
            {biz?.address ? <Text>{biz.address}</Text> : null}
            {biz?.email ? <Text>{biz.email}</Text> : null}
            {biz?.phone ? <Text>{biz.phone}</Text> : null}
            {biz?.website ? <Text>{biz.website}</Text> : null}
          </View>
          <View style={s.block}>
            <Text style={s.label}>{isQuote ? "Quote for" : "Bill to"}</Text>
            <Text style={s.strong}>{doc.bill_to_name ?? ""}</Text>
            {doc.bill_to_address ? <Text>{doc.bill_to_address}</Text> : null}
            {doc.bill_to_email ? <Text>{doc.bill_to_email}</Text> : null}
            {doc.bill_to_phone ? <Text>{doc.bill_to_phone}</Text> : null}
            {doc.bill_to_vat_no ? <Text>VAT no. {doc.bill_to_vat_no}</Text> : null}
          </View>
          <View style={[s.block, { maxWidth: 170 }]}>
            <View style={s.meta}><Text style={s.small}>Date</Text><Text>{d(doc.issue_date)}</Text></View>
            {doc.due_date ? <View style={s.meta}><Text style={s.small}>{isQuote ? "Valid until" : "Due"}</Text><Text>{d(doc.due_date)}</Text></View> : null}
            {doc.reference ? <View style={s.meta}><Text style={s.small}>Your ref.</Text><Text>{doc.reference}</Text></View> : null}
            {!isQuote ? <View style={[s.meta, { marginTop: 6 }]}><Text style={s.small}>Amount due</Text><Text style={s.strong}>{doc.status === "paid" ? r(0) : r(total)}</Text></View> : null}
          </View>
        </View>

        <View style={s.table}>
          <View style={s.th} fixed>
            <Text style={s.cDesc}>Description</Text>
            <Text style={s.cQty}>Qty</Text>
            <Text style={s.cPrice}>Price</Text>
            <Text style={s.cAmt}>Amount</Text>
          </View>
          {lines.map((l) => (
            <View key={l.id} style={s.tr} wrap={false}>
              <Text style={s.cDesc}>{l.description}</Text>
              <Text style={s.cQty}>{q(l.qty)}</Text>
              <Text style={s.cPrice}>{r(l.unit_price)}</Text>
              <Text style={s.cAmt}>{r(l.line_total)}</Text>
            </View>
          ))}
        </View>

        <View style={s.totals} wrap={false}>
          <View style={s.totRow}><Text style={s.small}>Subtotal</Text><Text>{r(subtotal)}</Text></View>
          {Number(doc.discount) > 0 ? <View style={s.totRow}><Text style={s.small}>Discount</Text><Text>-{r(doc.discount)}</Text></View> : null}
          {Number(doc.delivery) > 0 ? <View style={s.totRow}><Text style={s.small}>Delivery</Text><Text>{r(doc.delivery)}</Text></View> : null}
          <View style={s.grand}><Text style={s.grandText}>Total</Text><Text style={s.grandText}>{r(total)}</Text></View>
          {doc.status === "paid" ? (
            <Text style={[s.small, { marginTop: 4, textAlign: "right" }]}>Paid {d(doc.paid_on)}, thank you.</Text>
          ) : null}
        </View>

        {doc.notes ? (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Notes</Text>
            <Text>{doc.notes}</Text>
          </View>
        ) : null}

        {!isQuote && bank && doc.status !== "paid" ? (
          <View style={s.bank} wrap={false}>
            <Text style={s.label}>Pay by EFT</Text>
            {biz?.bank_name ? <Text>Bank: {biz.bank_name}</Text> : null}
            {biz?.bank_account_name ? <Text>Account name: {biz.bank_account_name}</Text> : null}
            {biz?.bank_account_no ? <Text>Account number: {biz.bank_account_no}</Text> : null}
            {biz?.bank_branch_code ? <Text>Branch code: {biz.bank_branch_code}</Text> : null}
            <Text>Reference: <Text style={s.strong}>{doc.number ?? ""}</Text></Text>
          </View>
        ) : null}

        {biz?.invoice_footer ? (
          <View style={s.section} wrap={false}><Text style={s.small}>{biz.invoice_footer}</Text></View>
        ) : null}

        <View style={s.footer} fixed>
          <Text>{biz?.trading_name ?? "ATGeneral"}{biz?.email ? ` · ${biz.email}` : ""}</Text>
          <Text render={({ pageNumber, totalPages }) => `${doc.number ?? "Draft"} · page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderDocumentPdf(input: PdfInput): Promise<Buffer> {
  return renderToBuffer(<DocumentPdf {...input} />);
}

export function pdfFileName(doc: Tables<"documents">, biz: Tables<"business_profile"> | null): string {
  const name = (biz?.trading_name ?? "ATGeneral").replace(/[^A-Za-z0-9]+/g, "");
  return `${name}-${doc.number ?? `draft-${doc.kind}`}.pdf`;
}

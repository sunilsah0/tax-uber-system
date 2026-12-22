import * as XLSX from "xlsx";
import { q, ensure } from "@/lib/db";
import { bas } from "@/lib/bas";
export const dynamic = "force-dynamic";
const n = (v) => (v == null || v === "" ? "" : Number(v)), R = (x) => Math.round(x * 100) / 100;
const sheet = (rows) => { const s = XLSX.utils.json_to_sheet(rows), k = Object.keys(rows[0] || {}); s["!cols"] = k.map((c) => ({ wch: Math.min(42, Math.max(c.length, ...rows.map((r) => String(r[c] ?? "").length)) + 2) })); return s; };
export async function GET(req) {
  try {
    await ensure();
    const set = new URL(req.url).searchParams.get("set") || "all", st = new URL(req.url).searchParams.get("status");
    let rows = ["email", "manual"].includes(set) ? await q`select * from bk_documents where kind=${set} order by client, doc_date` : await q`select * from bk_documents order by client, doc_date`;
    if (st) rows = rows.filter((r) => r.status === st);
    if (!rows.length) return Response.json({ error: "No records in this set yet" }, { status: 404 });
    const docs = rows.map((r) => ({ Status: r.status, Direction: r.direction, Type: r.doc_type, "Doc no": r.doc_number, "Doc date": r.doc_date, "Due date": r.due_date, "Period start": r.period_start, "Period end": r.period_end, Client: r.client, Form: r.form, "Org/Pers.nr": r.orgnr, "Client VAT no": r.client_vat_no, Issuer: r.issuer, "Issuer VAT no": r.issuer_vat_no, Counterparty: r.counterparty, Platform: r.platform, Vendor: r.vendor, Category: r.category, "BAS account (suggested)": r.bas_account, Currency: r.currency, "Net (excl VAT)": n(r.net_amount), "VAT rate %": n(r.vat_rate), VAT: n(r.vat_amount), "Total (incl VAT)": n(r.total_amount), Trips: n(r.trips), Hours: n(r.hours), Gross: n(r.gross), Tips: n(r.tips), "Platform fees": n(r.fees), Payment: r.payment_method, Source: r.source }));
    const lines = rows.flatMap((r) => (r.items || []).map((i) => ({ Client: r.client, "Doc no": r.doc_number, Issuer: r.issuer, Date: i.date, Description: i.description, Category: i.category ?? "", "BAS account (suggested)": r.direction === "expense" ? bas(i.category) ?? "" : "", Qty: i.qty ?? "", "VAT rate %": i.vat_rate ?? "", VAT: i.vat_amount ?? "", "Net (excl VAT)": i.net_amount ?? "" })));
    if (set === "csv") return new Response(XLSX.utils.sheet_to_csv(sheet(docs)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="skattebox-all.csv"' } });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet(docs), "Documents");
    if (lines.length) XLSX.utils.book_append_sheet(wb, sheet(lines), "Line items");
    if (set === "all") {
      const by = {}, mv = {};
      rows.forEach((r) => {
        const c = r.client || "(unassigned)", s = (by[c] ??= { Client: c, Documents: 0, "Income (net)": 0, "Output VAT": 0, "Expenses (net)": 0, "Input VAT": 0, Trips: 0, Hours: 0 });
        s.Documents++; s.Trips += +r.trips || 0; s.Hours += +r.hours || 0;
        const inc = r.direction === "income", v = +r.vat_amount || 0, net = +r.net_amount || 0, per = (r.doc_date || r.period_end || "").slice(0, 7), m = (mv[c + per] ??= { Client: c, Period: per, "05 Taxable sales": 0, "10 Output VAT 25%": 0, "11 Output VAT 12%": 0, "12 Output VAT 6%": 0, "48 Input VAT": 0 });
        if (inc) { s["Income (net)"] += net; s["Output VAT"] += v; if (+r.vat_rate > 0) m["05 Taxable sales"] += net; const k = +r.vat_rate === 25 ? "10 Output VAT 25%" : +r.vat_rate === 12 ? "11 Output VAT 12%" : +r.vat_rate === 6 ? "12 Output VAT 6%" : null; if (k) m[k] += v; }
        else { s["Expenses (net)"] += net; s["Input VAT"] += v; m["48 Input VAT"] += v; }
      });
      XLSX.utils.book_append_sheet(wb, sheet(Object.values(by).map((s) => ({ ...s, "Income (net)": R(s["Income (net)"]), "Output VAT": R(s["Output VAT"]), "Expenses (net)": R(s["Expenses (net)"]), "Input VAT": R(s["Input VAT"]), "VAT to pay (out − in)": R(s["Output VAT"] - s["Input VAT"]), "Result (income − expenses)": R(s["Income (net)"] - s["Expenses (net)"]) }))), "Summary per client");
      XLSX.utils.book_append_sheet(wb, sheet(Object.values(mv).map((m) => { const o = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typeof v === "number" ? R(v) : v])); o["49 VAT to pay / refund"] = R(m["10 Output VAT 25%"] + m["11 Output VAT 12%"] + m["12 Output VAT 6%"] - m["48 Input VAT"]); o.Note = "Draft per month - check boxes and period before filing"; return o; })), "Momsdeklaration (draft)");
    }
    return new Response(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="skattebox-${set}.xlsx"` } });
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
}

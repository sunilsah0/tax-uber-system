import * as XLSX from "xlsx";
import { q, ensure } from "@/lib/db";
export const dynamic = "force-dynamic";
const n = (v) => (v == null || v === "" ? "" : Number(v));
const sheet = (rows) => {
  const s = XLSX.utils.json_to_sheet(rows), keys = Object.keys(rows[0] || {});
  s["!cols"] = keys.map((k) => ({ wch: Math.min(42, Math.max(k.length, ...rows.map((r) => String(r[k] ?? "").length)) + 2) }));
  return s;
};
export async function GET(req) {
  try {
    await ensure();
    const set = new URL(req.url).searchParams.get("set") || "all";
    const rows = ["email", "manual"].includes(set) ? await q`select * from bk_documents where kind=${set} order by client, doc_date` : await q`select * from bk_documents order by client, doc_date`;
    if (!rows.length) return Response.json({ error: "No records in this set yet" }, { status: 404 });
    const docs = rows.map((r) => ({ Direction: r.direction, Type: r.doc_type, "Doc no": r.doc_number, "Doc date": r.doc_date, "Period start": r.period_start, "Period end": r.period_end, Client: r.client, Form: r.form, "Org/Pers.nr": r.orgnr, "Client VAT no": r.client_vat_no, Issuer: r.issuer, "Issuer VAT no": r.issuer_vat_no, Platform: r.platform, Vendor: r.vendor, Category: r.category, Currency: r.currency, "Net (excl VAT)": n(r.net_amount), "VAT rate %": n(r.vat_rate), VAT: n(r.vat_amount), "Total (incl VAT)": n(r.total_amount), Trips: n(r.trips), Hours: n(r.hours), Gross: n(r.gross), Tips: n(r.tips), "Platform fees": n(r.fees), Payment: r.payment_method, Source: r.source }));
    const lines = rows.flatMap((r) => (r.items || []).map((i) => ({ Client: r.client, "Doc no": r.doc_number, Issuer: r.issuer, Date: i.date, Description: i.description, Qty: i.qty ?? "", "VAT rate %": i.vat_rate ?? "", VAT: i.vat_amount ?? "", "Net (excl VAT)": i.net_amount ?? "" })));
    if (set === "csv") return new Response(XLSX.utils.sheet_to_csv(sheet(docs)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="skattebox-all.csv"' } });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet(docs), "Documents");
    if (lines.length) XLSX.utils.book_append_sheet(wb, sheet(lines), "Line items");
    if (set === "all") {
      const by = {};
      rows.forEach((r) => { const s = (by[r.client || "(unassigned)"] ??= { Client: r.client || "(unassigned)", Documents: 0, "Income (net)": 0, "Output VAT": 0, "Expenses (net)": 0, "Input VAT": 0, Trips: 0, Hours: 0 });
        s.Documents++; s.Trips += +r.trips || 0; s.Hours += +r.hours || 0;
        if (r.direction === "income") { s["Income (net)"] += +r.net_amount || 0; s["Output VAT"] += +r.vat_amount || 0; } else { s["Expenses (net)"] += +r.net_amount || 0; s["Input VAT"] += +r.vat_amount || 0; } });
      const R = (x) => Math.round(x * 100) / 100;
      XLSX.utils.book_append_sheet(wb, sheet(Object.values(by).map((s) => ({ ...s, "Income (net)": R(s["Income (net)"]), "Output VAT": R(s["Output VAT"]), "Expenses (net)": R(s["Expenses (net)"]), "Input VAT": R(s["Input VAT"]), "VAT to pay (out − in)": R(s["Output VAT"] - s["Input VAT"]), "Result (income − expenses)": R(s["Income (net)"] - s["Expenses (net)"]) }))), "Summary per client");
    }
    return new Response(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="skattebox-${set}.xlsx"` } });
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
}

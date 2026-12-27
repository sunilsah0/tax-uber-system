import * as XLSX from "xlsx";
import { q, ensure } from "@/lib/db";
import { bas } from "@/lib/bas";
import { docRows, lineRows, fullAOA, kvAOA, sheetName, converterSheets } from "@/lib/xl";
import JSZip from "jszip";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const R = (x) => Math.round(x * 100) / 100, NET = (r) => +(r.net_amount ?? r.total_amount) || 0;
const sheet = (rows) => { const s = XLSX.utils.json_to_sheet(rows), k = Object.keys(rows[0] || {}); s["!cols"] = k.map((c) => ({ wch: Math.min(42, Math.max(c.length, ...rows.map((r) => String(r[c] ?? "").length)) + 2) })); return s; };
const aoa = (a) => { const s = XLSX.utils.aoa_to_sheet(a); s["!cols"] = a[0].map((h, i) => ({ wch: Math.min(40, Math.max(String(h).length, ...a.slice(1, 80).map((r) => String(r[i] ?? "").length)) + 2) })); s["!freeze"] = { ySplit: 1 }; return s; };
const send = (wb, name) => new Response(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"` } });
const base = (n) => String(n || "file").replace(/\.[A-Za-z0-9]{2,4}$/, "").replace(/[^\p{L}\p{N} ._()-]+/gu, "_").slice(0, 80);
function convertBook(f) {
  const used = new Set(), wb = XLSX.utils.book_new();
  for (const sh of converterSheets(f)) { const ws = aoa(sh.aoa); XLSX.utils.book_append_sheet(wb, ws, sheetName(sh.name, used)); }
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}
const err = (m, s = 500) => Response.json({ error: m }, { status: s });
export async function GET(req) {
  try {
    await ensure();
    const u = new URL(req.url), set = u.searchParams.get("set") || "all", fid = u.searchParams.get("file"), st = u.searchParams.get("status");
    const conv = u.searchParams.get("convert");
    if (conv) {   // faithful document -> Excel conversion, one workbook per source file (zip when several)
      const ids = conv.split(",").map(Number).filter(Boolean), files = await q("select id,name,content from bk_files where id = any($1::int[]) order by id", [ids]);
      if (!files.length) return err("File not found", 404);
      if (files.length === 1 && !u.searchParams.get("zip")) return new Response(convertBook(files[0]), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(base(files[0].name) + ".xlsx")}` } });
      const zip = new JSZip(), seen = new Set();
      for (const f of files) { let n = base(f.name), k = n, i = 2; while (seen.has(k.toLowerCase())) k = `${n} (${i++})`; seen.add(k.toLowerCase()); zip.file(k + ".xlsx", convertBook(f)); }
      return new Response(await zip.generateAsync({ type: "nodebuffer" }), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="skattebox-excel-files.zip"` } });
    }
    const used = new Set(), wb = XLSX.utils.book_new(), add = (s, n) => XLSX.utils.book_append_sheet(wb, s, sheetName(n, used));
    if (fid) {   // one source file: summary + line items + key values + every row of every page
      const f = (await q`select * from bk_files where id=${+fid}`)[0]; if (!f) return err("File not found", 404);
      const recs = await q`select * from bk_documents where file_id=${f.id} order by id`;
      if (recs.length) { add(sheet(docRows(recs)), "Summary"); const l = lineRows(recs); if (l.length) add(sheet(l), "Line items"); }
      add(aoa(kvAOA([f])), "Key-values"); add(aoa(fullAOA([f])), "Full data");
      return send(wb, "skattebox-" + f.name.replace(/[^\w.-]+/g, "_").slice(0, 60));
    }
    if (set === "full") {   // every file, every page
      const files = await q`select id,name,content from bk_files order by id`; if (!files.length) return err("No files read yet", 404);
      add(aoa(fullAOA(files)), "All extracted data"); add(aoa(kvAOA(files)), "Key-values");
      return send(wb, "skattebox-full-data");
    }
    let rows = ["email", "manual"].includes(set) ? await q`select * from bk_documents where kind=${set} order by client, doc_date` : await q`select * from bk_documents order by client, doc_date`;
    if (st) rows = rows.filter((r) => r.status === st);
    if (!rows.length) return err("No records in this set yet", 404);
    const docs = docRows(rows);
    if (set === "csv") return new Response(XLSX.utils.sheet_to_csv(sheet(docs)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="skattebox-all.csv"' } });
    add(sheet(docs), "Documents"); const lines = lineRows(rows); if (lines.length) add(sheet(lines), "Line items");
    const ids = [...new Set(rows.map((r) => r.file_id).filter(Boolean))];
    if (ids.length) { const files = await q("select id,name,content from bk_files where id = any($1::int[]) order by id", [ids]); add(aoa(fullAOA(files)), "All extracted data"); add(aoa(kvAOA(files)), "Key-values"); }
    if (set === "all") {
      const by = {}, mv = {};
      rows.forEach((r) => {
        const c = r.client || "(unassigned)", s = (by[c] ??= { "Client / Klient": c, "Documents / Dokument": 0, "Income net / Intäkter netto": 0, "Output VAT / Utgående moms": 0, "Expenses net / Kostnader netto": 0, "Input VAT / Ingående moms": 0, "Trips / Resor": 0, "Hours / Timmar": 0 });
        s["Documents / Dokument"]++; s["Trips / Resor"] += +r.trips || 0; s["Hours / Timmar"] += +r.hours || 0;
        const inc = r.direction === "income", v = +r.vat_amount || 0, net = NET(r), per = (r.doc_date || r.period_end || "").slice(0, 7), m = (mv[c + per] ??= { "Client / Klient": c, "Period / Period": per, "05 Taxable sales / Momspliktig försäljning": 0, "10 Output VAT 25% / Utgående moms 25%": 0, "11 Output VAT 12% / Utgående moms 12%": 0, "12 Output VAT 6% / Utgående moms 6%": 0, "48 Input VAT / Ingående moms": 0 });
        if (inc) { s["Income net / Intäkter netto"] += net; s["Output VAT / Utgående moms"] += v; if (+r.vat_rate > 0) m["05 Taxable sales / Momspliktig försäljning"] += net; const k = +r.vat_rate === 25 ? "10 Output VAT 25% / Utgående moms 25%" : +r.vat_rate === 12 ? "11 Output VAT 12% / Utgående moms 12%" : +r.vat_rate === 6 ? "12 Output VAT 6% / Utgående moms 6%" : null; if (k) m[k] += v; }
        else { s["Expenses net / Kostnader netto"] += net; s["Input VAT / Ingående moms"] += v; m["48 Input VAT / Ingående moms"] += v; }
      });
      add(sheet(Object.values(by).map((s) => { const o = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "number" ? R(v) : v])); o["VAT to pay (out − in) / Moms att betala"] = R(s["Output VAT / Utgående moms"] - s["Input VAT / Ingående moms"]); o["Result / Resultat"] = R(s["Income net / Intäkter netto"] - s["Expenses net / Kostnader netto"]); return o; })), "Summary per client");
      add(sheet(Object.values(mv).map((m) => { const o = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typeof v === "number" ? R(v) : v])); o["49 VAT to pay / refund / Moms att betala eller få tillbaka"] = R(m["10 Output VAT 25% / Utgående moms 25%"] + m["11 Output VAT 12% / Utgående moms 12%"] + m["12 Output VAT 6% / Utgående moms 6%"] - m["48 Input VAT / Ingående moms"]); o["Note / Anmärkning"] = "Draft per month - check boxes and period before filing"; return o; })), "Momsdeklaration (draft)");
    }
    return send(wb, `skattebox-${set}`);
  } catch (e) { return err(e.message); }
}

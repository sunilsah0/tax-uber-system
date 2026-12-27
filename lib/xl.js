import { num } from "./util.js";
import { tr } from "./glossary.js";
export const cv = (s) => {   // keep ids/dates as text, turn clean amounts into numbers
  const t = String(s ?? "").trim();
  if (/^0\d/.test(t) && !/[.,]/.test(t)) return t;
  if (/^\d{9,}$/.test(t.replace(/\s/g, "")) && !/[.,]/.test(t)) return t;
  if (/^\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4}$/.test(t) || /^\d{4}[.\-/]\d{2}[.\-/]\d{2}/.test(t)) return t;
  if (/^[-−(]?\d[\d\s\u00a0.,]*\)?\s?(kr|SEK)?$/i.test(t)) { const v = num(t.replace("−", "-")); if (v != null) return v; }
  return t;
};
const nm = (s, used) => { let b = String(s).replace(/[\[\]:*?/\\]/g, " ").trim().slice(0, 28) || "Sheet", n = b, i = 2; while (used.has(n.toLowerCase())) n = b.slice(0, 26) + " " + i++; used.add(n.toLowerCase()); return n; };
export const sheetName = nm;
const N = (v) => (v == null || v === "" ? "" : Number(v));
export const docRows = (rows) => rows.map((r) => ({ "Status / Status": r.status, "Direction / Typ": r.direction === "income" ? "income / intäkt" : r.direction === "expense" ? "expense / kostnad" : r.direction, "Document type / Dokumenttyp": r.doc_type, "Doc no / Dokumentnr": r.doc_number, "Doc date / Datum": r.doc_date, "Due date / Förfallodatum": r.due_date, "Period start / Periodstart": r.period_start, "Period end / Periodslut": r.period_end, "Client / Klient": r.client, "Form / Företagsform": r.form, "Org no / Org.nr": r.orgnr, "Client VAT no / Klientens momsnr": r.client_vat_no, "Issuer / Utfärdare": r.issuer, "Issuer VAT no / Utfärdarens momsnr": r.issuer_vat_no, "Counterparty / Motpart": r.counterparty, "Platform / Plattform": r.platform, "Vendor / Leverantör": r.vendor, "Category / Kategori": r.category, "BAS account (suggested) / BAS-konto (förslag)": r.bas_account, "Currency / Valuta": r.currency, "Net excl. VAT / Netto exkl. moms": N(r.net_amount), "VAT rate % / Momssats %": N(r.vat_rate), "VAT / Moms": N(r.vat_amount), "Total incl. VAT / Totalt inkl. moms": N(r.total_amount), "Trips / Resor": N(r.trips), "Hours / Timmar": N(r.hours), "Gross / Brutto": N(r.gross), "Tips / Dricks": N(r.tips), "Platform fees / Plattformsavgifter": N(r.fees), "Payout / Utbetalning": N(r.payout_amount), "Payment / Betalsätt": r.payment_method, "Notes / Anteckningar": r.notes, "Source / Källa": r.source }));
export const lineRows = (rows) => rows.flatMap((r) => (r.items || []).map((i) => ({ "Client / Klient": r.client, "Doc no / Dokumentnr": r.doc_number, "Issuer / Utfärdare": r.issuer, "Date / Datum": i.date ?? "", "Description / Beskrivning": i.description, "English (auto)": tr(i.description) === i.description ? "" : tr(i.description), "Category / Kategori": i.category ?? "", "Qty / Antal": i.qty ?? "", "VAT rate % / Momssats %": i.vat_rate ?? "", "VAT / Moms": i.vat_amount ?? "", "Net excl. VAT / Netto exkl. moms": i.net_amount ?? "" })));
// every row of every page: File | Page | Block | Row | cells... | English (auto)
export function fullAOA(files) {
  const body = []; let max = 1;
  for (const f of files) for (const pg of f.content || []) for (const b of pg.blocks) b.rows.forEach((r, i) => { max = Math.max(max, r.length); body.push([f.name, pg.name || `Page ${pg.page}`, b.type === "image-ocr" ? "image (OCR)" : b.type === "sheet" ? "sheet" : "text/table", i + 1, ...r.map(cv), "\u0000" + r.join(" | ")]); });
  const head = ["File / Fil", "Page / Sida", "Block / Typ", "Row / Rad", ...Array.from({ length: max }, (_, i) => `Cell ${i + 1} / Cell ${i + 1}`), "English (auto)"];
  return [head, ...body.map((r) => { const tail = r.pop().slice(1), cells = r.slice(4); while (cells.length < max) cells.push(""); const en = tr(tail); return [...r.slice(0, 4), ...cells, en !== tail ? en : ""]; })];
}
export function kvAOA(files) {
  const out = [["File / Fil", "Page / Sida", "Label / Etikett", "English label (auto)", "Value / Värde"]];
  for (const f of files) for (const pg of f.content || []) for (const b of pg.blocks) for (const r0 of b.rows) {
    const r = r0.filter((x) => String(x).trim() !== "");
    const add = (label, value) => out.push([f.name, pg.name || `Page ${pg.page}`, label, tr(label) === label ? "" : tr(label), cv(value)]);
    let any = false;
    r.forEach((c, i) => { const m = c.match(/^([^:]{2,45}):\s*(\S.*)$/); if (m) { add(m[1].trim(), m[2].trim()); any = true; } else if (/:$/.test(c) && r[i + 1] !== undefined) { add(c.replace(/:$/, "").trim(), r[i + 1]); any = true; } });
    if (!any && r.length === 2 && /[A-Za-zÅÄÖåäö]{3}/.test(r[0]) && /^[-−(]?\d[\d\s.,]*\)?\s?(kr|SEK|%)?$/i.test(r[1])) add(r[0], r[1]);
  }
  return out;
}

// Converter format: one sheet per page exactly as printed (text), then clean numbers, then English
export function converterSheets(f) {
  const out = [], num = [["Page / Sida", "Row / Rad"]], en = [["Page / Sida", "Row / Rad"]]; let max = 1, anyEn = false;
  for (const pg of f.content || []) {
    const rows = []; let n = 0;
    for (const b of pg.blocks) { if (b.type === "image-ocr") rows.push(["— Text read from an image in this page (OCR) / Text inläst från bild —"]); for (const r of b.rows) { rows.push(r.map(String)); max = Math.max(max, r.length); n++; num.push([pg.name || `Page ${pg.page}`, n, ...r.map(cv)]); const t = r.map(tr); if (t.some((x, i) => x !== r[i])) anyEn = true; en.push([pg.name || `Page ${pg.page}`, n, ...t]); } }
    out.push({ name: pg.name || `Page ${pg.page}`, aoa: rows.length ? rows : [[""]] });
  }
  const hd = (a) => { for (let i = 1; i <= max; i++) a[0].push(`Cell ${i}`); return a; };
  out.push({ name: "Numbers (all pages)", aoa: hd(num) }); if (anyEn) out.push({ name: "English (auto)", aoa: hd(en) });
  return out;
}

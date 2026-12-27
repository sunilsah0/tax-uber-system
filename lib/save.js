import { q, ensure } from "./db";
export const COLS = ["direction","doc_type","doc_number","doc_date","period_start","period_end","client","form","orgnr","client_vat_no","issuer","issuer_vat_no","platform","currency","net_amount","vat_amount","total_amount","vat_rate","trips","hours","gross","tips","fees","vendor","category","payment_method","items","source","kind","due_date","counterparty","bas_account","email_id","status","raw_text","payout_amount","notes","file_id"];
const title = (n) => n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ab|Hb|Kb)\b/g, (x) => x.toUpperCase());
export async function saveRecords(rows, source, kind, email_id = null, file_id = null) {
  await ensure(); let saved = 0, dup = 0;
  const known = new Map((await q`select name from bk_clients union select distinct client from bk_documents where client is not null`).map((r) => [r.name.toLowerCase().replace(/\s+/g, " ").trim(), r.name]));
  for (const r0 of rows) {
    const r = { ...r0, source, kind, email_id, file_id, status: r0.status || "needs_review" };
    if (r.client) { const k = r.client.toLowerCase().replace(/\s+/g, " ").trim(); r.client = known.get(k) || (r.client === r.client.toUpperCase() ? title(r.client) : r.client.trim()); known.set(r.client.toLowerCase(), r.client); }
    if (r.doc_number) {
      const x = await q("select 1 from bk_documents where doc_number=$1 and coalesce(issuer,'')=$2 limit 1", [r.doc_number, r.issuer || ""]);
      if (x.length) { dup++; continue; }
    }
    const ph = COLS.map((c, i) => (c === "items" ? `$${i + 1}::jsonb` : `$${i + 1}`));
    await q(`insert into bk_documents(${COLS.join(",")}) values(${ph.join(",")})`, COLS.map((c) => (c === "items" ? JSON.stringify(r.items || []) : r[c] ?? null)));
    saved++;
  }
  return { saved, dup, text: `${saved} saved${dup ? `, ${dup} duplicate skipped` : ""}` };
}

import { q, ensure } from "./db";
export const COLS = ["direction","doc_type","doc_number","doc_date","period_start","period_end","client","form","orgnr","client_vat_no","issuer","issuer_vat_no","platform","currency","net_amount","vat_amount","total_amount","vat_rate","trips","hours","gross","tips","fees","vendor","category","payment_method","items","source","kind","due_date","counterparty","bas_account","email_id","status","raw_text"];
export async function saveRecords(rows, source, kind, email_id = null) {
  await ensure(); let saved = 0, dup = 0;
  for (const r0 of rows) {
    const r = { ...r0, source, kind, email_id, status: r0.status || "needs_review" };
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

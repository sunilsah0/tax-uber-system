import { q, ensure } from "@/lib/db";
import { chatGroq } from "@/lib/extract";
import { coverage, missingIncome } from "@/lib/coverage";
export const maxDuration = 60;
const R = (x) => Math.round((+x || 0) * 100) / 100;
export async function POST(req) {
  try {
    await ensure(); const { question, history = [] } = await req.json();
    const docs = await q`select id,doc_type,direction,doc_number,doc_date,period_start,period_end,client,issuer,vendor,counterparty,platform,category,net_amount,vat_amount,total_amount,status,raw_text from bk_documents order by id desc limit 300`;
    const emails = await q`select from_name,from_addr,subject,received_at,status,reason,client,docs from bk_emails order by coalesce(received_at,created_at) desc limit 40`;
    const clients = await q`select name,orgnr,form,emails,platforms,notes from bk_clients`;
    const today = new Date().toISOString().slice(0, 10), month = today.slice(0, 7), tot = {};
    for (const r of docs) {
      const c = r.client || "(unassigned)", mo = (r.doc_date || r.period_end || "").slice(0, 7), t = (tot[c + mo] ??= { client: c, month: mo, income_net: 0, output_vat: 0, expense_net: 0, input_vat: 0, docs: 0 });
      t.docs++; if (r.direction === "income") { t.income_net = R(t.income_net + +r.net_amount); t.output_vat = R(t.output_vat + +r.vat_amount); } else { t.expense_net = R(t.expense_net + +r.net_amount); t.input_vat = R(t.input_vat + +r.vat_amount); }
    }
    const names = [...new Set([...docs.map((d) => d.client).filter(Boolean), ...clients.map((c) => c.name)])];
    const missing = names.map((c) => ({ client: c, month, days_without_income_document: missingIncome(coverage(docs, emails, c, month).map, today).map((d) => d.slice(8)) }));
    const words = question.toLowerCase().match(/[a-zåäö0-9-]{4,}/g) || [];
    const hits = docs.map((d) => ({ d, s: words.filter((w) => (d.raw_text || "").toLowerCase().includes(w)).length })).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 2).map((x) => `[doc ${x.d.doc_number || x.d.id}] ` + x.d.raw_text.slice(0, 900));
    const compact = docs.slice(0, 50).map(({ raw_text, ...d }) => d);
    const data = JSON.stringify({ today, clients, totals_per_client_month: Object.values(tot), missing_income_days_this_month: missing, documents: compact, recent_emails: emails, text_matches: hits }).slice(0, 15000);
    const sys = `You are the assistant inside Skattebox, a bookkeeping inbox for a Swedish accounting firm whose clients are Uber/Foodora/Bolt drivers (AB and enskild firma). Answer ONLY from DATA. Amounts are SEK. direction income = money earned by the client, expense = cost. Be concise; use bullet points for lists and quote document numbers. If the data does not contain the answer, say so and say what to upload or check. Reply in the language of the question (Swedish or English). Do not give final tax advice; remind the accountant to verify before filing.\nDATA:\n${data}`;
    return Response.json({ answer: await chatGroq([{ role: "system", content: sys }, ...history.slice(-6), { role: "user", content: question }]) });
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
}

const D = /^\d{4}-\d{2}-\d{2}$/;
export const daysOf = (month) => { const [y, m] = month.split("-").map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(); return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`); };
const day = (v) => { try { return new Date(v).toISOString().slice(0, 10); } catch { return ""; } };
export function coverage(docs, emails, client, month) {
  const days = daysOf(month), map = Object.fromEntries(days.map((d) => [d, { income: 0, expense: 0, email: 0 }]));
  for (const r of docs) {
    if ((r.client || "") !== client) continue;
    const s = r.period_start || r.doc_date; if (!D.test(s || "")) continue;
    const e = D.test(r.period_end || "") ? r.period_end : s;
    for (const d of days) if (d >= s && d <= e) map[d][r.direction === "income" ? "income" : "expense"]++;
  }
  for (const m of emails) { if (m.client !== client || !m.received_at) continue; const d = day(m.received_at); if (map[d]) map[d].email++; }
  return { days, map };
}
export const missingIncome = (map, today) => Object.keys(map).filter((d) => d <= today && !map[d].income);

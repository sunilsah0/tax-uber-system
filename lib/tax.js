// Swedish tax ESTIMATOR for income year 2026 (Skatteverket "Belopp och procent 2026"). Estimates only - verify before filing.
export const T = { year: 2026, pbb: 59200, egen: 0.2897, schablon: 0.25, skikt: 643000, stat: 0.2, kommun: 0.3238, bolag: 0.206, ag: 0.3142, momsFree: 120000 };
const r2 = (x) => Math.round(x * 100) / 100, R = (x) => Math.round(x);
export function grundavdrag(ffi, pbb = T.pbb) {
  const a = ffi / pbb; let g;
  if (a <= 0.99) g = 0.423 * pbb; else if (a <= 2.72) g = 0.423 * pbb + 0.2 * (ffi - 0.99 * pbb); else if (a <= 3.11) g = 0.77 * pbb; else if (a <= 7.88) g = 0.77 * pbb - 0.1 * (ffi - 3.11 * pbb); else g = 0.293 * pbb;
  return Math.max(0, Math.min(ffi, Math.ceil(g / 100) * 100));
}
export function jobbskatteavdrag(ai, ga, k, pbb = T.pbb) {   // structure of the published formula; treated as an approximation
  let b; if (ai <= 0.91 * pbb) b = ai - ga; else if (ai <= 3.24 * pbb) b = 0.91 * pbb + 0.3874 * (ai - 0.91 * pbb) - ga; else if (ai <= 8.08 * pbb) b = 1.813 * pbb + 0.251 * (ai - 3.24 * pbb) - ga; else b = 3.027 * pbb - ga;
  return Math.max(0, b * k);
}
export function estimateEF({ profit = 0, salary = 0, otherIncome = 0, otherExpenses = 0, kommun = T.kommun, withheld = 0, prelimPaid = 0 }) {
  const p = Math.max(0, profit), egen = p * T.egen / (1 + T.egen), sch = egen * T.schablon;
  const ffi = Math.max(0, p - sch + salary + otherIncome - otherExpenses), ga = grundavdrag(ffi), taxable = Math.max(0, Math.floor((ffi - ga) / 100) * 100);
  const kom = taxable * kommun, stat = Math.max(0, taxable - T.skikt) * T.stat, jsa = Math.min(kom, jobbskatteavdrag(Math.max(0, p - sch + salary), ga, kommun));
  const incomeTax = kom + stat - jsa, total = egen + incomeTax, paid = withheld + prelimPaid;
  return { kind: "EF", profit, egen: R(egen), schablon: R(sch), ffi: R(ffi), grundavdrag: ga, taxable, kommunal: R(kom), statlig: R(stat), jsa: R(jsa), incomeTax: R(incomeTax), total: R(total), paid: R(paid), balance: R(total - paid), fskattMonth: R(Math.max(0, total - withheld) / 12) };
}
export function estimateAB({ income = 0, expenses = 0, salaryCost = 0, prelimPaid = 0 }) {
  const wage = salaryCost * (1 + T.ag), pbt = income - expenses - wage, tax = Math.max(0, pbt) * T.bolag;
  return { kind: "AB", profit: pbt, wageCost: R(wage), egen: 0, incomeTax: R(tax), total: R(tax), paid: R(prelimPaid), balance: R(tax - prelimPaid), fskattMonth: R(tax / 12) };
}
const yr = (r) => String(r.doc_date || r.period_end || r.period_start || "").slice(0, 4);
export function clientTax(docs, client, year, profile = {}, form = "") {
  const d = docs.filter((r) => (r.client || "") === client && yr(r) === String(year));
  const sum = (dir, k) => d.filter((r) => r.direction === dir).reduce((a, r) => a + (+r[k] || 0), 0);
  const sumN = (dir) => d.filter((r) => r.direction === dir).reduce((a, r) => a + (+(r.net_amount ?? r.total_amount) || 0), 0), income = sumN("income"), expenses = sumN("expense"), outVat = sum("income", "vat_amount"), inVat = sum("expense", "vat_amount");
  const isAB = /AB/i.test(form || d.find((r) => r.form)?.form || ""), pr = { salary: +profile.salary || 0, withheld: +profile.salary_tax || 0, otherIncome: +profile.other_income || 0, otherExpenses: +profile.other_expenses || 0, prelimPaid: +profile.prelim_paid || 0, kommun: profile.kommun ? +profile.kommun / 100 : T.kommun };
  const est = isAB ? estimateAB({ income, expenses, salaryCost: pr.salary, prelimPaid: pr.prelimPaid }) : estimateEF({ profit: income - expenses, ...pr });
  return { docs: d, count: d.length, review: d.filter((r) => r.status !== "approved").length, income, expenses, profit: income - expenses, outVat, inVat, vatToPay: outVat - inVat, isAB, est };
}
// ---------- deadlines (2027 pattern; verify on skatteverket.se) ----------
const wk = (y, m, d) => { let t = new Date(Date.UTC(y, m - 1, d)); while ([0, 6].includes(t.getUTCDay())) t = new Date(t.getTime() + 864e5); return t.toISOString().slice(0, 10); };
export function vatDue(period, key, year, isAB) {
  if (period === "monthly") { const m = +key; return m === 12 ? wk(year + 1, 1, 26) : wk(year, m + 1, 26); }
  if (period === "yearly") return isAB ? wk(year + 1, 8, 17) : wk(year + 1, 5, 12);
  return [wk(year, 5, 12), wk(year, 8, 17), wk(year, 11, 12), wk(year + 1, 2, 12)][+key - 1];
}
export function vatPeriods(docs, client, year, period, isAB) {
  const keys = period === "monthly" ? Array.from({ length: 12 }, (_, i) => i + 1) : period === "yearly" ? [1] : [1, 2, 3, 4];
  return keys.map((k) => {
    const d = docs.filter((r) => (r.client || "") === client && yr(r) === String(year)).filter((r) => { const m = +String(r.doc_date || r.period_end || "").slice(5, 7); return period === "monthly" ? m === k : period === "yearly" ? true : Math.ceil(m / 3) === k; });
    const out = d.filter((r) => r.direction === "income").reduce((a, r) => a + (+r.vat_amount || 0), 0), inn = d.filter((r) => r.direction === "expense").reduce((a, r) => a + (+r.vat_amount || 0), 0);
    return { key: k, label: period === "monthly" ? `${year}-${String(k).padStart(2, "0")}` : period === "yearly" ? String(year) : `${year} Q${k}`, due: vatDue(period, k, year, isAB), out: r2(out), in: r2(inn), pay: r2(out - inn), docs: d.length };
  });
}
export function deadlines(client, todayISO, limit = 8) {
  const t = +todayISO.slice(0, 4), out = [], isAB = /AB/i.test(client.form || ""), per = client.vat_period || "quarterly";
  for (const y of [t - 1, t]) {
    out.push({ date: isAB ? wk(y + 1, 8, 1) : wk(y + 1, 5, 2), kind: "income tax", label: `${isAB ? "Inkomstdeklaration 2 (AB)" : "Inkomstdeklaration 1 + NE-bilaga"} for ${y}` });
    for (const p of vatPeriods([], client.name, y, per, isAB)) out.push({ date: p.due, kind: "moms", label: `Momsdeklaration ${p.label}` });
  }
  for (let i = 0; i < 3; i++) { const m = new Date(Date.UTC(t, +todayISO.slice(5, 7) - 1 + i, 1)); out.push({ date: wk(m.getUTCFullYear(), m.getUTCMonth() + 1, m.getUTCMonth() === 7 ? 17 : 12), kind: "f-skatt", label: "Preliminary tax (F-skatt) payment" }); }
  return out.filter((d) => d.date >= todayISO).sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit);
}
// ---------- NE-bilaga pre-fill (EF) ----------
export function neMap(docs) {
  const inc = docs.filter((r) => r.direction === "income"), exp = docs.filter((r) => r.direction === "expense"), S = (a) => a.reduce((s, r) => s + (+r.net_amount || 0), 0);
  const R1 = S(inc.filter((r) => +r.vat_rate > 0)), R2 = S(inc.filter((r) => !(+r.vat_rate > 0))), rep = S(exp.filter((r) => /meal|represent/i.test(r.category || "")));
  const R5 = S(exp.filter((r) => /goods|material|supplies|equipment/i.test(r.category || ""))), R6 = S(exp) - R5;
  return { R1, R2, R5, R6, R7: 0, R11: R1 + R2 - R5 - R6, R13: rep };
}
export const KB = `TAX FACTS (income year 2026, Skatteverket): egenavgifter 28.97% (born 1959+), avdrag 25% schablon on egenavgifter; skiktgräns 643,000 (state tax 20% above), brytpunkt 660,400; average kommunalskatt 32.38%; bolagsskatt 20.6%; arbetsgivaravgift 31.42%; VAT 25/12/6%; VAT exemption limit 120,000 SEK turnover; prisbasbelopp 59,200. Enskild firma files Inkomstdeklaration 1 + NE-bilaga (R1 momspliktiga intäkter, R2 momsfria, R5 varor/material/tjänster, R6 övriga externa kostnader, R7 anställd personal, R11 bokfört resultat, R13 icke avdragsgilla kostnader e.g. representation, R47 överskott -> INK1 punkt 10.1) and a moms return; deadline 2027: 3 May (anstånd to 31 May). AB files Inkomstdeklaration 2 (deadline depends on financial year end; calendar year about 1 Aug) plus årsredovisning to Bolagsverket. Moms: yearly EF 12 May, quarterly 12 May/17 Aug/12 Nov/12 Feb, monthly 26th. F-skatt preliminary tax is paid monthly around the 12th. Keep bookkeeping 7 years.`;

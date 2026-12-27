// Deterministic parsers for known Swedish platform documents. They work on rows of cells (see content.js).
import { num, iso } from "./util.js";
const NUMCELL = /^[-−(]?\d[\d\s\u00a0.,]*\)?\s?(kr|SEK)?$/i;
const flat = (c) => c.pages.flatMap((p) => p.blocks.flatMap((b) => b.rows.map((r) => r.filter((x) => String(x).trim() !== ""))));
const txt = (r) => r.join(" ");
const nums = (r) => r.filter((c) => NUMCELL.test(String(c).trim())).map((c) => num(String(c).replace("−", "-")));
const rowBy = (rows, re) => rows.find((r) => re.test(txt(r)));
const first = (rows, re) => rows.find((r) => re.test(r[0] || ""));
const g = (t, re) => (t.match(re) || [])[1]?.trim() || null;
const ab = (x) => (x == null ? null : Math.abs(x));
export function parseFoodToday(c) {
  const rows = flat(c), t = rows.map(txt).join("\n");
  if (!/Food Today/.test(t) || !/Utbetalningsrapport/.test(t)) return null;
  const head = rowBy(rows, /\(\d{6}-?\d{4}\)/), m = head && txt(head).match(/^(.*?)\s*\((\d{6}-?\d{4})\)/), pay = g(t, /Utbetalningsdag:?\s*(\d{4}-\d{2}-\d{2})/), per = t.match(/Period:?\s*(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})/);
  const line = (r) => { const x = r.slice(1).map(String); const v = (s) => num((String(s).match(/-?[\d\s.,]+/) || [])[0]); const cells = r.filter((q) => /\d/.test(q)); return { name: r[0], ex: v(cells[0]), vat: v(cells[1]), rate: +(String(cells[1]).match(/\((\d+)/) || [])[1] || null, inc: v(cells[2]) }; };
  const sales = rows.filter((r) => /^Försäljning /.test(r[0])).map(line), fees = rows.filter((r) => /^Avräkning/.test(r[0])).map(line);
  const ts = first(rows, /^Total försäljning/), tf = first(rows, /^Total avräkning/), paid = num(g(t, /UTBETALT BELOPP:\s*([\d\s.,]+)\s*kr/i));
  const base = { client: m?.[1] || null, orgnr: m?.[2] || null, doc_date: pay, period_start: per?.[1], period_end: per?.[2], platform: "Food Today", counterparty: "Food Today", currency: "SEK" };
  const out = [{ ...base, direction: "income", doc_type: "payout_report", doc_number: `Utbetalning ${pay}`, issuer: "Food Today", net_amount: nums(ts)[0], vat_amount: nums(ts)[1], total_amount: nums(ts)[2], vat_rate: sales[0]?.rate, payout_amount: paid,
    items: sales.map((s) => ({ description: s.name, qty: 1, vat_rate: s.rate, vat_amount: s.vat, net_amount: s.ex })) }];
  if (tf) out.push({ ...base, direction: "expense", doc_type: "platform_fees", doc_number: `Avräkning ${pay}`, vendor: "Food Today", issuer: "Food Today", category: "platform_fee", net_amount: ab(nums(tf)[0]), vat_amount: ab(nums(tf)[1]), total_amount: ab(nums(tf)[2]), vat_rate: 25,
    items: fees.map((s) => ({ description: s.name, qty: 1, vat_rate: s.rate, vat_amount: ab(s.vat), net_amount: ab(s.ex), category: "platform_fee" })) });
  return out;
}
export function parseBolt(c) {
  const rows = flat(c), t = rows.map(txt).join("\n");
  if (!/Balansrapport/.test(t) || !/Provision i appen|Intäkter från betalningar i appen/.test(t)) return null;
  const v = (label) => { const r = rows.find((x) => (x[0] || "").trim() === label); return r ? nums(r).pop() ?? null : null; };
  const gi = rows.findIndex((r) => /^Genererad/.test(txt(r))), client = rows[gi + 1] && txt(rows[gi + 1]).trim();
  const d = [...t.matchAll(/(\d{1,2}) ([a-zåäö]+) \([^)]*\),? (\d{4})/gi)].map((x) => iso(`${x[1]} ${x[2]} ${x[3]}`));
  const gen = iso(g(t, /Genererad\s+(\d{1,2} [A-Za-z]+,? \d{4})/)), inc = v("Intäkt"), fee = ab(v("Provision i appen")), start = d[0], mon = (start || "").slice(0, 7);
  const base = { client, orgnr: g(t, /Org\.? nummer:?\s*([\d-]+)/), client_vat_no: g(t, /Momsregistreringsnr\.?:?\s*(SE\w+)/), doc_date: gen, period_start: start, period_end: d[1], platform: "Bolt", currency: "SEK" };
  const line = (label, k) => v(label) != null ? { description: label, qty: 1, net_amount: v(label), category: k } : null;
  return [{ ...base, direction: "income", doc_type: "earnings_report", doc_number: `Bolt ${mon} ${client}`, issuer: "Bolt", counterparty: "Bolt", net_amount: inc, total_amount: inc, payout_amount: ab(v("Veckoutbetalning")), tips: v("Dricks från kunder"),
    items: [line("Intäkter från betalningar i appen"), line("Åkeriets kampanjintäkter"), line("Dricks från kunder")].filter(Boolean),
    notes: `VAT is not shown on this report: amounts are treated as net, check VAT with Bolt's invoice. Opening balance ${v("Startsaldo")}, closing balance ${v("Slutligt saldo")}, cash payments to driver ${v("Kontantbetalningar till förare")}, weekly payouts ${v("Veckoutbetalning")}.` },
  ...(fee != null ? [{ ...base, direction: "expense", doc_type: "platform_fees", doc_number: `Bolt provision ${mon} ${client}`, vendor: "Bolt", issuer: "Bolt", category: "platform_fee", net_amount: fee, total_amount: fee, items: [{ description: "Provision i appen", qty: 1, net_amount: fee, category: "platform_fee" }], notes: "VAT on the commission is not shown on this report." }] : [])];
}
export function parseUberMonthly(c) {
  const rows = flat(c), t = rows.map(txt).join("\n");
  if (!/Skattesammanfattning/.test(t) || !/Uber B\.V\./.test(t)) return null;
  const p = t.match(/(\d{1,2})-(\d{1,2}) ([A-Za-zåäö]+) (\d{4})/), km = t.match(/(\d[\d ]*)\s+(\d+)\s*\n?\s*Totalt antal kilometer\s+Resor/);
  const client = g(t, /plattformen,\s*(.+?)!/), vatNo = g(t, /Momsnr\.?:?\s*(SE\w+)/);
  const R = (label) => nums(first(rows, new RegExp("^" + label)) || []), rev = R("Reseintäkter"), oth = R("Intäkter från andra tjänster"), tot = R("Totala intäkter"), fee = R("Uber-serviceavgift"), pay = nums(first(rows, /^Total utbetalning/) || []).pop();
  const s = p ? iso(`${p[1]} ${p[3]} ${p[4]}`) : null, e = p ? iso(`${p[2]} ${p[3]} ${p[4]}`) : null, base = { client, client_vat_no: vatNo, issuer: "Uber B.V.", issuer_vat_no: g(t, /VAT:\s*(NL\w+)/), platform: "Uber", counterparty: "Uber B.V.", currency: "SEK", period_start: s, period_end: e, doc_date: e };
  return [{ ...base, direction: "income", doc_type: "tax_summary", doc_number: `Uber ${(s || "").slice(0, 7)} ${client}`, net_amount: tot[0], vat_amount: tot[1], total_amount: tot[2], trips: km ? +km[2] : null, payout_amount: pay,
    items: [{ description: "Reseintäkter", qty: 1, vat_amount: rev[1], net_amount: rev[0] }, { description: "Intäkter från andra tjänster", qty: 1, vat_amount: 0, net_amount: oth[0] }],
    notes: km ? `Total distance ${km[1].trim()} km, ${km[2]} trips.` : null },
  ...(fee.length ? [{ ...base, direction: "expense", doc_type: "platform_fees", doc_number: `Uber serviceavgift ${(s || "").slice(0, 7)} ${client}`, vendor: "Uber B.V.", category: "platform_fee", net_amount: fee[0], vat_amount: fee[1] ?? 0, total_amount: fee[2] ?? fee[0], vat_rate: 0, items: [{ description: "Uber-serviceavgift", qty: 1, vat_amount: fee[1] ?? 0, net_amount: fee[0], category: "platform_fee" }] }] : [])];
}
export function parseFoodora(c) {
  const rows = flat(c), t = rows.map(txt).join("\n");
  if (!/Självfaktura/.test(t) || !/foodora/i.test(t)) return null;
  const cell = rows.flat().find((x) => /^[A-ZÅÄÖ][\wåäöÅÄÖ .&-]* (HB|KB|AB)$/.test(x) && !/foodora/i.test(x)), per = t.match(/för perioden\s+(\d{2}\.\d{2}\.\d{4})\s*-\s*(\d{2}\.\d{2}\.\d{4})/), no = g(t, /Fakturanummer:\s*(\d+)/);
  const L = (re) => { const r = first(rows, re); return r ? nums(r) : []; }, pick = (a, i) => (a[i] ?? null);
  const del = L(/^Utkörningsorders/), pick1 = L(/^Avhämtningsorders/), d1 = L(/^Rabatt enligt avtal/), d2 = L(/^Rabatt avhämtningsorders/), net1 = L(/^Era försäljningar exkl/).pop(), vat1 = L(/^Moms 12/).pop(), tot1 = L(/^Totalt \(1\)/).pop();
  const n2 = ab(L(/^Foodoras försäljningar exkl/).pop()), v2 = ab(L(/^Er ingående moms/).pop()), tot2 = ab(L(/^Totalt \(2\)/).pop()), pay = L(/^Vi betalar ut/).pop(), round = L(/^Öresavrundning/).pop(), desc2 = (first(rows, /Utvald|Januari/) || [])[0];
  const base = { client: cell || null, orgnr: g(t, /Org\. Nr\.:\s*(\d+)/), client_vat_no: g(t, /Moms Nr:\s*(SE\w+)/), issuer: "Foodora AB Stockholm", issuer_vat_no: g(t, /Momsreg\.? nr\.?\s*(SE\d+)/), platform: "Foodora", counterparty: "Foodora AB", doc_date: iso(g(t, /Datum:\s*(\d{2}-\d{2}-\d{4})/)), due_date: iso(g(t, /Förfallodatum:\s*(\d{2}-\d{2}-\d{4})/)), period_start: per && iso(per[1]), period_end: per && iso(per[2]), currency: "SEK" };
  return [{ ...base, direction: "income", doc_type: "self_billed_invoice", doc_number: `${no}-1`, net_amount: net1, vat_amount: vat1, total_amount: tot1, vat_rate: 12, trips: (del[0] || 0) + (pick1[0] || 0), payout_amount: pay,
    items: [{ description: "Utkörningsorders (delivery orders)", qty: del[0], vat_rate: 12, net_amount: del[2] }, { description: "Avhämtningsorders (pickup orders)", qty: pick1[0], vat_rate: 12, net_amount: pick1[2] }, { description: "Rabatt enligt avtal 15 % (discount)", qty: d1[0], net_amount: d1[3] }, { description: "Rabatt avhämtningsorders 15 % (pickup discount)", qty: d2[0], net_amount: d2[3] }],
    notes: `Gross ${pick(del, 1)} + ${pick(pick1, 1)} SEK before discount. Net payout (invoice 1 + 2) ${pay}, rounding ${round}. Order-by-order list is in the full data export.` },
  ...(n2 != null ? [{ ...base, direction: "expense", doc_type: "expense_invoice", doc_number: `${no}-2`, vendor: "Foodora AB", category: "marketing", net_amount: n2, vat_amount: v2, total_amount: tot2, vat_rate: 25, items: [{ description: desc2 || "Foodora charges", qty: L(/^Januari/)[0], vat_rate: 25, vat_amount: v2, net_amount: n2, category: "marketing" }] }] : [])];
}
export function parseCabonline(c) {
  const rows = flat(c), t = rows.map(txt).join("\n");
  if (!/Cabonline/.test(t) || !/Underlag kontanter/.test(t)) return null;
  const hd = rowBy(rows, /^\d{4,6} .*(AB|HB)/) || [], p = t.match(/Period\s*:\s*(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})/), rep = g(t, /\/(\d{4}-\d{2}-\d{2})\//), car = g(t, /Bil\s+(\d+)/);
  const items = []; let last = null;
  for (let r of rows) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(r[0]) && /^\d{2}:\d{2}/.test(r[1] || "")) r = [r[0] + " " + r[1], ...r.slice(2)];
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(r[0]) && r.length >= 5) { last = r[0]; items.push({ date: r[0].slice(0, 10), description: `${r[0].slice(11)} driver ${r[1]} taxi ${r[2]} tariff ${r[3]}`, qty: 1, net_amount: num(r[4]) }); }
    else if (last && r.length === 4 && /^\d+$/.test(r[0]) && NUMCELL.test(r[3])) items.push({ date: last.slice(0, 10), description: `extra on same trip: driver ${r[0]} taxi ${r[1]} tariff ${r[2]}`, qty: 1, net_amount: num(r[3]) });
  }
  const sum = first(rows, /^Summa Kontant/) || [], tripN = +(g(txt(sum), /Turer:\s*(\d+)/) || 0) || null, total = nums(sum).pop() ?? num(g(txt(sum), /Turer:\s*\d+\s+(-?[\d\s.,]+)$/)) ?? items.reduce((a, i) => a + i.net_amount, 0);
  const client = (hd.find((x) => /(AB|HB)$/.test(x)) || "").trim() || null;
  return [{ direction: "income", doc_type: "cash_report", doc_number: `Cabonline kontanter ${rep} ${hd[0] || ""}`.trim(), doc_date: rep, period_start: p?.[1], period_end: p?.[2], client, issuer: "Cabonline", counterparty: "Cabonline", platform: "Cabonline", currency: "SEK", net_amount: total, total_amount: total, trips: tripN, items,
    notes: `Cash fares for taxi ${car}; fleet no ${hd[0] || ""}; driver contact ${hd[2] || ""}. VAT is not shown on this report: amount treated as net, check VAT.` }];
}
export const ROW_PARSERS = [parseFoodToday, parseBolt, parseUberMonthly, parseFoodora, parseCabonline];

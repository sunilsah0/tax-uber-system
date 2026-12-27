import * as XLSX from "xlsx";
import { num, iso, r2, M3 } from "./util.js";
import { bas } from "./bas.js";
import { ROW_PARSERS } from "./parsers.js";
import { pdfContent, imageContent, sheetContent, textContent, docxContent, htmlContent, countRows } from "./content.js";
export { num, iso };
const NUMK = ["payout_amount","net_amount","vat_amount","total_amount","vat_rate","trips","hours","gross","tips","fees"];
export function norm(r) {
  const o = { ...r };
  NUMK.forEach((k) => (o[k] = num(o[k])));
  ["doc_date", "period_start", "period_end", "due_date"].forEach((k) => (o[k] = iso(o[k])));
  o.currency ||= "SEK";
  o.direction = o.direction === "expense" || o.direction === "income" ? o.direction : /expense|receipt/.test(o.doc_type || "") ? "expense" : "income";
  if (o.client && /\bAB\b/i.test(o.client)) o.form ||= "AB";
  // fix OCR/LLM mistakes: total is the most reliable number; VAT rate decides the split
  if (o.total_amount != null) {
    let rate = o.vat_rate;
    if (rate == null && o.vat_amount != null && o.total_amount) { const ratio = o.vat_amount / o.total_amount; rate = [[25, 0.2], [12, 0.1071], [6, 0.0566]].sort((a, b) => Math.abs(a[1] - ratio) - Math.abs(b[1] - ratio))[0][0]; }
    const mismatch = o.net_amount != null && o.vat_amount != null && Math.abs(o.net_amount + o.vat_amount - o.total_amount) > 0.05;
    if (rate != null && (mismatch || o.vat_amount == null || o.net_amount == null)) { o.vat_amount = r2((o.total_amount * rate) / (100 + rate)); o.net_amount = r2(o.total_amount - o.vat_amount); }
    o.vat_rate = rate;
  } else if (o.net_amount != null && o.vat_amount != null) { o.total_amount = r2(o.net_amount + o.vat_amount); }
  if (o.vat_rate == null && o.net_amount && o.vat_amount != null) o.vat_rate = Math.round((o.vat_amount / o.net_amount) * 100);
  if (o.direction === "income" && o.net_amount == null && o.gross != null) o.net_amount = o.gross;
  o.items = Array.isArray(o.items) ? o.items.map((i) => ({ date: iso(i.date), description: i.description ?? null, category: i.category ?? null, qty: num(i.qty), vat_rate: num(i.vat_rate), vat_amount: num(i.vat_amount), net_amount: num(i.net_amount) })) : [];
  if (o.direction === "expense") o.bas_account ||= bas(o.category);
  return o;
}
const hasData = (o) => [o.net_amount, o.total_amount, o.gross, o.fees, o.trips, o.hours].some((v) => v != null);

// ---------- deterministic parsers ----------
const amt = "(\\d[\\d \\u00a0]*[.,]\\d{2})";
export function parseUber(t0) {
  const t = t0.replace(/\u00a0/g, " ");
  if (!/Fakturanummer/i.test(t) || !/Uber|Foodora|Bolt|Wolt/i.test(t)) return null;
  const g = (re) => (t.match(re) || [])[1]?.trim() || null;
  const vats = [...t.matchAll(/Momsnr\.?:?\s*(SE\w+)/g)].map((m) => m[1]);
  const p = t.match(/Fakturaperiod:\s*(\d{4}-\d{2}-\d{2})\s*-\s*(\d{4}-\d{2}-\d{2})/);
  const issuer = g(/^\s*([A-ZÅÄÖ][\w .&-]*? AB)\b/), client = g(/åt:\s*(.+? AB)\b/);
  const net = num(g(new RegExp("Totalt\\s+nettobelopp\\s+" + amt, "i")));
  const vm = t.match(new RegExp("Totalt\\s+Moms\\s+(\\d+(?:[.,]\\d+)?)\\s?%\\s+" + amt, "i"));
  const total = num(g(new RegExp("Totalt\\s+belopp\\s+att\\s+betala\\s+" + amt, "i")));
  const tail = t.slice(Math.max(0, t.search(/Nettobelopp/i)));
  const known = (d) => (/kampanj/i.test(d) ? "Kampanjtjänster och inbjudningsavgifter" : /leverans/i.test(d) ? "Leveranstjänster" : null);
  const items = [...tail.matchAll(new RegExp("(\\d{1,2} [a-zåäö]{3,5}\\.? \\d{4})\\s+(.+?)\\s+(\\d+)\\s+(\\d+(?:[.,]\\d+)?)\\s?%\\s+" + amt + "\\s*kr\\s+" + amt + "\\s*kr", "gis"))].map((m) => ({
    date: m[1], description: known(m[2]) ? known(m[2]) + (p ? ` ${p[1]} - ${p[2]}` : "") : m[2].replace(/\s+/g, " ").trim(), qty: m[3], vat_rate: m[4], vat_amount: m[5], net_amount: m[6] }));
  return { direction: "income", doc_type: "self_billed_invoice", doc_number: g(/Fakturanummer:\s*([A-Z0-9-]+)/), doc_date: g(/Fakturadatum:\s*(\d{1,2} [a-zåäö]+\.? \d{4})/i),
    period_start: p?.[1], period_end: p?.[2], client, form: client && /AB$/.test(client) ? "AB" : null, orgnr: g(/Organisationsnummer:?\s*([\d-]+)/), client_vat_no: vats[1] || null,
    issuer, issuer_vat_no: vats[0] || null, platform: /Eats/i.test(issuer || "") ? "Uber Eats" : (t.match(/Uber|Foodora|Bolt|Wolt/i) || [null])[0], currency: "SEK",
    net_amount: net, vat_amount: vm ? num(vm[2]) : null, vat_rate: vm ? num(vm[1]) : null, total_amount: total, items };
}
export function parseReceipt(t) {   // last-resort fallback for Swedish receipts when the AI is unavailable
  const tri = t.match(/Total\s+([\d.,]+)\s+([\d.,]+)\s+([\d.,]+)/);
  const tot = t.match(/TOTAL\D{0,6}([\d]+[.,]\d{2})/i) || t.match(/(?:Mastercard|Visa|Kort)\D{0,12}([\d]+[.,]\d{2})/i);
  const d = t.match(/\b(20\d{2})[-.]?(\d{2})[-.]?(\d{2})\b/), rate = t.match(/(\d{1,2})[.,]0\s?%/);
  const vat = t.match(/VAT\s*nr:?\s*(SE\w+)/i), kv = t.match(/KVITTO[\s\S]{0,40}?(\d{6,8})\s+20/i);
  const VEND = [[/clas\s*oh[il1]{1,2}son/i, "Clas Ohlson"], [/circle\s*k/i, "Circle K"], [/okq8/i, "OKQ8"], [/preem/i, "Preem"], [/\bica\b/i, "ICA"], [/\bcoop\b/i, "Coop"], [/willys/i, "Willys"], [/biltema/i, "Biltema"], [/elgiganten/i, "Elgiganten"], [/mediamarkt/i, "MediaMarkt"], [/pressbyr/i, "Pressbyrån"], [/\bshell\b/i, "Shell"], [/telia/i, "Telia"], [/tele2/i, "Tele2"]];
  const known = (VEND.find(([re]) => re.test(t)) || [])[1];
  const first = known || t.split("\n").map((s) => s.replace(/[^A-Za-zÅÄÖåäö ]/g, "").trim()).find((s) => s.length > 4);
  const total = num(tri?.[1]) ?? num(tot?.[1]); if (total == null) return null;
  return { direction: "expense", doc_type: "receipt", doc_number: kv?.[1] || null, doc_date: d ? `${d[1]}-${d[2]}-${d[3]}` : null, issuer: first || null, vendor: first || null, issuer_vat_no: vat?.[1] || null,
    total_amount: total, vat_rate: rate ? +rate[1] : 25, payment_method: /mastercard|visa|kort/i.test(t) ? "card" : null, currency: "SEK" };
}

export function parseGeneric(t0) {   // English "PAYER / PAYEE" payment invoices (e.g. employee expense reimbursement)
  const t = t0.replace(/\u00a0/g, " ");
  if (!/Invoice\s*#/i.test(t) || !/PAYER/i.test(t)) return null;
  const g = (re) => (t.match(re) || [])[1]?.trim() || null, A = "(\\d[\\d,]*\\.\\d{2})";
  const CAT = "Travel Expense|Client Meals|Office\\s*&\\s*Equipment|Accommodation|Allowance\\s*\\/\\s*Stipend";
  const cat = (x) => (/travel/i.test(x) ? "travel" : /meal/i.test(x) ? "meals" : /office/i.test(x) ? "office_equipment" : /accommodation/i.test(x) ? "accommodation" : "allowance");
  const payer = g(/PAYER[^)]*\)\s*(.+? AB)\b/i), payee = g(/PAYEE[^)]*\)\s*([A-Z][\w.&-]*)/);
  const tail = t.slice(Math.max(0, t.search(/Amount \(SEK\)/i)));
  const items = [...tail.matchAll(new RegExp(`(\\d{4}-\\d{2}-\\d{2})\\s+(${CAT})\\s+(.+?)\\s+${A}(?=\\s+\\d{4}-\\d{2}-\\d{2}|\\s+Subtotal)`, "gis"))].map((m) => ({ date: m[1], category: cat(m[2]), description: `${m[2].replace(/\s+/g, " ")}: ${m[3].replace(/\s+/g, " ")}`, qty: 1, vat_rate: 0, vat_amount: 0, net_amount: m[4] }));
  return { direction: "expense", doc_type: "expense_invoice", doc_number: g(/Invoice\s*#:\s*([A-Z0-9-]+)/i), doc_date: g(/\bDate:\s*([A-Za-z]+ \d{1,2}, \d{4})/), due_date: g(/Due\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})/),
    client: payer, form: payer && /AB$/.test(payer) ? "AB" : null, orgnr: g(/Org\.?\s*No\.?:\s*([\d-]+)/i), issuer: payer, counterparty: payee, currency: "SEK",
    net_amount: g(new RegExp("Subtotal\\s+" + A)), vat_amount: g(new RegExp("Withholding\\s*\\(if applicable\\)\\s*" + A)) ?? 0, vat_rate: 0, total_amount: g(new RegExp("Total Payable[^\\d]*" + A)), items };
}

// ---------- Groq (text only, so any current model works) ----------
let MODELS;
const GH = () => ({ Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" });
export async function groqModels() {
  if (MODELS) return MODELS;
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is missing");
  const r = await fetch("https://api.groq.com/openai/v1/models", { headers: GH() });
  if (!r.ok) throw new Error("Groq models " + r.status + ": " + (await r.text()).slice(0, 150));
  const ids = (await r.json()).data.map((m) => m.id);
  const chat = ids.filter((i) => !/whisper|tts|guard|safeguard|orpheus|embed|compound/i.test(i));
  const pref = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"].filter((m) => ids.includes(m));
  return (MODELS = { candidates: [...new Set([process.env.GROQ_TEXT_MODEL, ...pref, ...chat])].filter(Boolean).slice(0, 4), ids });
}
const PROMPT = `You extract bookkeeping data for a Swedish accountant whose clients are Uber / Uber Eats / Foodora / Bolt / Wolt drivers (AB companies or enskild firma).
Return ONLY a JSON object {"records":[...]} with ONE record per document. The text may come from OCR and contain misread characters: use the arithmetic (net + VAT = total) to fix obvious digit errors.
Keys:
direction: "income" or "expense". INCOME = statements, payouts or invoices from the platform to or on behalf of the driver; "Faktura utfärdad av Uber ... åt <client>" is a self-billing invoice = income of <client>. EXPENSE = receipts and supplier invoices paid by the driver/company (fuel, phone, car, parking...).
doc_type: income_statement | self_billed_invoice | expense_invoice | receipt
doc_number, doc_date (YYYY-MM-DD), due_date (YYYY-MM-DD), period_start, period_end (YYYY-MM-DD), counterparty (the other party: platform/payer for income, supplier or payee for expenses),
client (the driver or company the books are for; null for a receipt that names nobody), form ("AB" or "Enskild firma"), orgnr, client_vat_no, issuer (who issued the document), issuer_vat_no,
platform (Uber, Uber Eats, Foodora, Bolt, Wolt or null), currency (SEK),
net_amount (excl. VAT), vat_amount, total_amount (amount actually paid/payable, incl. VAT), vat_rate (percent),
trips, hours (online/ride hours), gross (gross earnings if the document shows it), tips, fees (platform commission / service fees),
vendor (seller, for expenses), category (fuel, phone, car_service, parking, toll, insurance, food, equipment, other), payment_method,
items: every line item as {date, description, category, qty, vat_rate, vat_amount, net_amount}.\nIf the document is an invoice between a company (PAYER) and a person (PAYEE) that books the amounts as company expenses, set client = the payer company, direction = expense, counterparty = the payee.
Plain numbers in SEK ("1 161,67 kr" = 1161.67). null when not present. Never invent values.`;
async function groqCall(messages, json) {
  const { candidates } = await groqModels(); let last = "no model available";
  for (const model of candidates) for (const j of json ? [true, false] : [false]) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", headers: GH(), body: JSON.stringify({ model, temperature: 0, messages, ...(j ? { response_format: { type: "json_object" } } : {}) }) });
    if (r.ok) return (await r.json()).choices[0].message.content || "";
    last = `Groq ${r.status} (${model}): ` + (await r.text()).slice(0, 160);
    if ([401, 413, 429].includes(r.status)) throw new Error(last);
    if (!(r.status === 400 && j)) break;
  }
  throw new Error(last);
}
export const chatGroq = (messages) => groqCall(messages, false);
async function ask(text) {
  const c = await groqCall([{ role: "user", content: PROMPT + "\n\nDocument text:\n" + text.slice(0, 14000) }], true);
  return JSON.parse(c.slice(c.indexOf("{"), c.lastIndexOf("}") + 1)).records || [];
}
const sum = (a) => a.reduce((s, i) => s + (num(i.net_amount) || 0), 0);
const rowsText = (c) => c.pages.map((p) => `--- ${p.name || "Page " + p.page} ---\n` + p.blocks.map((b) => b.rows.map((r) => r.filter(Boolean).join(" | ")).join("\n")).join("\n")).join("\n");
export async function structure(content, text) {   // -> { records, source }
  for (const P of ROW_PARSERS) { const r = P(content); if (r?.length) return { records: r.map(norm).filter(hasData), source: "rules" }; }
  const det = parseUber(text) || parseGeneric(text); let llm = [], err;
  try { llm = await ask(rowsText(content)); } catch (e) { err = e; }
  let rows;
  if (det) { const base = llm[0] || {}, d = Object.fromEntries(Object.entries(det).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length))); const ok = base.items?.length && det.net_amount != null && Math.abs(sum(base.items) - det.net_amount) < 0.05; rows = [{ ...base, ...d, items: ok ? base.items : det.items }, ...llm.slice(1)]; }
  else if (llm.length) rows = llm;
  else { const rc = parseReceipt(text); if (rc) rows = [rc]; else throw err || new Error("No income or expense amounts recognised"); }
  return { records: rows.map(norm).filter(hasData), source: det || !llm.length ? "rules" : "ai" };
}
export const fromText = async (text) => structure(textContent(text), text);
// Reads EVERY page: returns the full content (pages/tables/OCR) plus the structured income/expense records
export async function readFile(name, type, buf, opt = {}) {
  const n = name.toLowerCase(); let content;
  if (/\.(png|jpe?g|webp|heic|heif|tiff?|gif|bmp)$/.test(n) || type?.startsWith("image/")) content = await imageContent(buf);
  else if (n.endsWith(".pdf") || type === "application/pdf") content = await pdfContent(buf);
  else if (/\.(xlsx?|xlsm|ods|csv)$/.test(n)) content = sheetContent(buf);
  else if (/\.docx$/.test(n)) content = await docxContent(buf);
  else if (/\.html?$/.test(n)) content = htmlContent(buf.toString("utf8"));
  else if (/\.(txt|text|md|json|xml|tsv|log|eml)$/.test(n) || !/\.\w{2,5}$/.test(n) || !/[\x00-\x08]/.test(buf.subarray(0, 2000).toString("latin1"))) content = textContent(buf.toString("utf8"));
  else throw new Error(`Unsupported file type (${n.match(/\.\w+$/)?.[0] || "unknown"}). Supported: PDF, photos/scans (JPG, PNG, TIFF, GIF, WEBP), Word (.docx), Excel/CSV/ODS, HTML and text. Old .doc/.ppt files: save as .docx/.pdf first.`);
  if (!countRows(content)) throw new Error("No text could be read from this file (empty or unreadable scan)");
  let records = [], structErr = null, source = null;
  if (!opt.convertOnly) try { const s = await structure(content, content.text); records = s.records; source = s.source; } catch (e) { structErr = e.message; }
  return { content, text: content.text, records, structErr, source };
}

import * as XLSX from "xlsx";
import path from "path";
import { createWorker } from "tesseract.js";
import { getResolvedPDFJS, extractText } from "unpdf";
import sharp from "sharp";
import JSZip from "jszip";

// ---------- OCR (free, local, Swedish + English) ----------
let W;
const worker = () => (W ||= createWorker("swe+eng", 1, { langPath: path.join(process.cwd(), "tessdata"), gzip: false, cachePath: "/tmp/tess" }).catch((e) => { W = null; throw e; }));
// returns rows of cells; words on a line are split into cells where the horizontal gap is large
export async function ocrRowsRaw(png) {
  const w = await worker(), r = await w.recognize(png, {}, { blocks: true, text: true });
  const lines = [];
  for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) lines.push(l);
  if (!lines.length) return String(r.data.text || "").split("\n").map((s) => s.trim()).filter(Boolean).map((s) => [s]);
  return lines.map((l) => {
    const ws = (l.words || []).filter((x) => x.text && x.text.trim()); if (!ws.length) return null;
    const h = Math.max(8, ...ws.map((x) => x.bbox.y1 - x.bbox.y0)), cells = [{ t: ws[0].text, x0: ws[0].bbox.x0, x1: ws[0].bbox.x1 }];
    for (let i = 1; i < ws.length; i++) { const l = cells[cells.length - 1]; if (ws[i].bbox.x0 - ws[i - 1].bbox.x1 > h * 1.6) cells.push({ t: ws[i].text, x0: ws[i].bbox.x0, x1: ws[i].bbox.x1 }); else { l.t += " " + ws[i].text; l.x1 = ws[i].bbox.x1; } }
    return cells;
  }).filter(Boolean);
}
export async function ocrRows(png) { const raw = await ocrRowsRaw(png); return alignRows(raw.map((r) => r.map((c) => (typeof c === "string" ? { t: c, x0: 0, x1: 1 } : c))), 14); }
export async function prepImage(buf) {   // keep the photo as is (filters made OCR worse); only fix rotation and huge sizes
  const meta = await sharp(buf).metadata();
  let p = sharp(buf).rotate(); if ((meta.width || 0) > 2400) p = p.resize({ width: 2400 });
  return p.png().toBuffer();
}
// ---------- column alignment: cells keep their x position, so every table row lines up under the right header ----------
export function alignRows(rows, tol = 3) {   // bands of table-like rows are aligned to shared columns; plain text rows stay as they are
  const tab = rows.map((r) => r.length >= 2), inBand = rows.map((_, i) => tab[i] || (i > 0 && i < rows.length - 1 && tab[i - 1] && tab[i + 1])), out = [];
  const band = (rs) => {   // the row with the most cells defines the columns; every other cell goes to the nearest column
    const ref = rs.reduce((b, r) => (r.length > b.length ? r : b), rs[0]), cols = ref.map((c) => [c.x0, c.x1]), bounds = cols.slice(1).map((c, i) => (cols[i][1] + c[0]) / 2);
    const colOf = (c, single) => { const m = single ? c.x0 + 1 : (c.x0 + c.x1) / 2; let i = 0; while (i < bounds.length && m > bounds[i]) i++; return i; };
    return rs.map((r) => { const o = Array(cols.length).fill(""); for (const c of r) { const i = colOf(c, r.length === 1); if (!o[i]) o[i] = c.t; else if (i > 0 && !o[i - 1]) { o[i - 1] = o[i]; o[i] = c.t; } else if (i + 1 < o.length && !o[i + 1]) o[i + 1] = c.t; else o[i] += " " + c.t; } while (o.length > 1 && o[o.length - 1] === "") o.pop(); return o; });
  };
  for (let i = 0; i < rows.length;) {
    if (!inBand[i]) { out.push(rows[i].map((c) => c.t)); i++; continue; }
    let j = i; while (j < rows.length && inBand[j]) j++;
    out.push(...band(rows.slice(i, j))); i = j;
  }
  return out;
}
// ---------- PDF text layer -> rows of cells using positions ----------
function pdfRows(items) {
  const its = items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10 }));
  its.sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of its) { const l = lines.find((L) => Math.abs(L.y - it.y) <= Math.max(2, it.h * 0.45)); if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] }); }
  return lines.sort((a, b) => b.y - a.y).map((L) => {
    L.items.sort((a, b) => a.x - b.x); const cells = []; let prev = null;
    for (const it of L.items) {
      const gap = prev ? it.x - (prev.x + prev.w) : 0;
      if (!prev || gap > Math.max(4, it.h * 0.6)) cells.push({ t: it.s.trim(), x0: it.x, x1: it.x + it.w }); else { const l = cells[cells.length - 1]; l.t += (gap > it.h * 0.12 ? " " : "") + it.s.trim(); l.x1 = it.x + it.w; }
      prev = it;
    }
    return cells.filter((c) => c.t);
  }).filter((r) => r.length);
}
const toks = (s) => (String(s).toLowerCase().match(/[a-zåäö0-9]{3,}/g) || []);
export async function pdfContent(buf, budgetMs = 40000) {
  const t0 = Date.now(), pdfjs = await getResolvedPDFJS(), doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise, pages = [], O = pdfjs.OPS; let ocrN = 0, text = "", stream = "";
  try { stream = (await extractText(doc, { mergePages: true })).text || ""; } catch {}   // reading-order text, used by the invoice parsers
  for (let p = 1; p <= Math.min(doc.numPages, 80); p++) {
    const page = await doc.getPage(p), blocks = [], rows = alignRows(pdfRows((await page.getTextContent()).items), 3);
    if (rows.length) { blocks.push({ type: "text", rows }); text += rows.map((r) => r.join(" ")).join("\n") + "\n"; }
    const have = new Set(toks(text)), ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length && ocrN < 12 && Date.now() - t0 < budgetMs; i++) {   // tables are often pictures inside the PDF
      const fn = ops.fnArray[i]; let o = null;
      if (fn === O.paintInlineImageXObject) o = ops.argsArray[i][0];
      else if (fn === O.paintImageXObject) { const nm = ops.argsArray[i][0]; o = await new Promise((r) => (nm.startsWith("g_") ? page.commonObjs : page.objs).get(nm, r)); }
      if (!o?.data || o.width < 300 || o.height < 60 || o.kind === 1) continue;
      const png = await sharp(Buffer.from(o.data.buffer, o.data.byteOffset, o.data.byteLength), { raw: { width: o.width, height: o.height, channels: o.kind === 3 ? 4 : 3 } }).flatten({ background: "#fff" }).resize({ width: Math.max(o.width, 1800) }).png().toBuffer();
      ocrN++;
      const orows = (await ocrRows(png)).filter((r) => { const t = toks(r.join(" ")); return t.length && t.filter((x) => !have.has(x)).length / t.length > 0.3; });   // drop decorative / duplicate content
      if (orows.length >= 2) { blocks.push({ type: "image-ocr", rows: orows }); text += orows.map((r) => r.join(" ")).join("\n") + "\n"; }
    }
    pages.push({ page: p, blocks });
  }
  const ocrText = pages.flatMap((p) => p.blocks.filter((b) => b.type === "image-ocr")).map((b) => b.rows.map((r) => r.join(" ")).join("\n")).join("\n");
  return { pages, text: (stream || text) + (ocrText ? "\n" + ocrText : ""), numPages: doc.numPages };
}
export async function imageContent(buf) { const rows = await ocrRows(await prepImage(buf)); return { pages: [{ page: 1, blocks: [{ type: "image-ocr", rows }] }], text: rows.map((r) => r.join(" ")).join("\n"), numPages: 1 }; }
export function sheetContent(buf) {
  const wb = XLSX.read(buf, { raw: true }), pages = [], text = [];
  wb.SheetNames.forEach((n, i) => { const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }).map((r) => r.map((c) => String(c).trim())).filter((r) => r.some(Boolean)); pages.push({ page: i + 1, name: n, blocks: [{ type: "sheet", rows }] }); text.push(`Sheet ${n}`, ...rows.map((r) => r.join(" ; "))); });
  return { pages, text: text.join("\n"), numPages: pages.length };
}
export function textContent(str) { const rows = String(str).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (l.includes("\t") ? l.split("\t") : l.split(/\s{3,}/))); return { pages: [{ page: 1, blocks: [{ type: "text", rows }] }], text: str, numPages: 1 }; }
export const countRows = (c) => c.pages.reduce((a, p) => a + p.blocks.reduce((b, k) => b + k.rows.length, 0), 0);
// label: value pairs found in the content
export function keyValues(content) {
  const out = [];
  for (const pg of content.pages) for (const b of pg.blocks) for (const r of b.rows) {
    let m;
    if (r.length === 1 && (m = r[0].match(/^([^:]{2,45}):\s*(\S.*)$/))) out.push({ page: pg.page, label: m[1].trim(), value: m[2].trim() });
    else if (r.length >= 2 && /:$/.test(r[0])) out.push({ page: pg.page, label: r[0].replace(/:$/, ""), value: r.slice(1).join(" ") });
    else if (r.length === 2 && /[A-Za-zÅÄÖåäö]{3}/.test(r[0]) && /^[-−(]?\d[\d\s.,]*\)?\s?(kr|SEK|%)?$/i.test(r[1])) out.push({ page: pg.page, label: r[0], value: r[1] });
  }
  return out;
}

const ent = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
export async function docxContent(buf) {   // Word .docx: paragraphs and tables in reading order
  const zip = await JSZip.loadAsync(buf), f = zip.file("word/document.xml"); if (!f) throw new Error("This is not a valid .docx file");
  const xml = await f.async("string"), rows = [];
  const para = (x) => ent(x.replace(/<w:tab\/>/g, "<w:t>\t</w:t>").replace(/<w:br\/>/g, "<w:t> </w:t>").match(/<w:t(?: [^>]*)?>[\s\S]*?<\/w:t>/g)?.map((t) => t.replace(/<[^>]+>/g, "")).join("") || "").trim();
  for (const m of xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>/g)) {
    if (m[0].startsWith("<w:tbl>")) { for (const tr of m[0].match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []) rows.push((tr.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((tc) => (tc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(para).filter(Boolean).join(" "))); }
    else { const t = para(m[0]); if (t) rows.push([t]); }
  }
  return { pages: [{ page: 1, name: "Document", blocks: [{ type: "text", rows }] }], text: rows.map((r) => r.join(" ")).join("\n"), numPages: 1 };
}
export function htmlContent(str) {   // HTML pages / saved web invoices: table cells become cells, other blocks become lines
  const t = ent(String(str).replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "").replace(/<\/t[dh]>/gi, "\t").replace(/<\/tr>|<br\s*\/?>|<\/(p|div|h\d|li|table|section)>/gi, "\n").replace(/<[^>]+>/g, ""));
  return textContent(t.split("\n").map((l) => l.replace(/[ \u00a0]+/g, " ").replace(/ ?\t ?/g, "\t").trim()).filter(Boolean).join("\n"));
}

import crypto from "crypto";
import { q, ensure } from "./db";
import { readFile, structure } from "./extract";
import { saveRecords } from "./save";
import { countRows } from "./content.js";
const kindOf = (n, t) => (/\.pdf$/i.test(n) ? "pdf" : /\.(xlsx?|csv)$/i.test(n) ? "sheet" : /image/.test(t || "") || /\.(png|jpe?g|webp)$/i.test(n) ? "image" : "text");
// Reads a file completely (all pages, tables, images), stores the full content, then the income/expense records
export async function ingest({ name, type, buf, emailId = null, client = null, source, kind, convertOnly = false }) {
  await ensure();
  const hash = crypto.createHash("sha1").update(buf).digest("hex"), ex = await q`select id,content,text,pages,email_id,client,(select count(*)::int from bk_documents d where d.file_id=bk_files.id) records from bk_files where hash=${hash}`;
  if (ex.length) {   // same file read before; if it was only converted, add the income/expense records now when they are asked for
    const f = ex[0]; if (convertOnly || f.records > 0) return { text: "already converted/read earlier, reusing it", dup: true, saved: 0, fileId: f.id };
    try { const s = await structure({ pages: f.content, text: f.text, numPages: f.pages }, f.text); s.records.forEach((x) => (x.client ||= client || f.client)); const sv = s.records.length ? await saveRecords(s.records, source, kind, emailId || f.email_id, f.id) : { saved: 0, text: "no income/expense fields recognised" }; return { text: `already read earlier; ${sv.text}`, dup: true, saved: sv.saved, fileId: f.id }; } catch (e) { return { text: "already read earlier (" + e.message + ")", dup: true, saved: 0, fileId: f.id }; }
  }
  const r = await readFile(name, type, buf, { convertOnly });
  const f = await q`insert into bk_files(hash,name,kind,pages,rows,email_id,source,client,content,text,struct_source,struct_error) values(${hash},${name},${kindOf(name, type)},${r.content.numPages},${countRows(r.content)},${emailId},${source},${client},${JSON.stringify(r.content.pages)}::jsonb,${(r.text || "").slice(0, 200000)},${r.source},${r.structErr}) returning id`;
  r.records.forEach((x) => (x.client ||= client));
  const s = convertOnly ? { saved: 0, text: "converted" } : r.records.length ? await saveRecords(r.records, source, kind, emailId, f[0].id) : { saved: 0, text: "no income/expense fields recognised, full data is still saved" };
  return { text: `${r.content.numPages} page(s), ${countRows(r.content)} rows read; ${s.text}${r.structErr ? ` (${r.structErr})` : ""}`, saved: s.saved, fileId: f[0].id };
}

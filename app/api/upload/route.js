import { extractFile } from "@/lib/extract";
import { saveRecords } from "@/lib/save";
export const maxDuration = 60;
export async function POST(req) {
  const fd = await req.formData(), client = (fd.get("client") || "").toString().trim() || null, log = [];
  for (const f of fd.getAll("files")) {
    try { const rows = await extractFile(f.name, f.type, Buffer.from(await f.arrayBuffer())); rows.forEach((r) => (r.client ||= client)); log.push(`✓ ${f.name}: ${(await saveRecords(rows, "Upload: " + f.name, "manual")).text}`); }
    catch (e) { log.push(`✗ ${f.name}: ${e.message}`); }
  }
  return Response.json({ log });
}

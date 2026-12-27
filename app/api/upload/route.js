import { ingest } from "@/lib/ingest";
export const maxDuration = 60;
export async function POST(req) {
  const fd = await req.formData(), client = (fd.get("client") || "").toString().trim() || null, log = [], convertOnly = fd.get("mode") === "convert";
  for (const f of fd.getAll("files")) {
    try { const r = await ingest({ name: f.name, type: f.type, buf: Buffer.from(await f.arrayBuffer()), client, source: "Upload: " + f.name, kind: "manual", convertOnly }); log.push(`✓ ${f.name}: ${r.text}`); }
    catch (e) { log.push(`✗ ${f.name}: ${e.message}`); }
  }
  return Response.json({ log });
}

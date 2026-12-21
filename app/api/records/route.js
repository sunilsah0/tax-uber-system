import { q, ensure } from "@/lib/db";
import { saveRecords } from "@/lib/save";
import { norm } from "@/lib/extract";
export const dynamic = "force-dynamic";
const err = (e) => Response.json({ error: e.message }, { status: 500 });
export async function GET() { try { await ensure(); return Response.json(await q`select * from bk_documents order by id desc`); } catch (e) { return err(e); } }
export async function POST(req) {
  try { const b = await req.json(); Object.keys(b).forEach((k) => b[k] === "" && (b[k] = null)); await saveRecords([norm({ ...b, doc_type: "manual" })], "Manual entry", "manual"); return Response.json({ ok: true }); } catch (e) { return err(e); }
}
export async function PATCH(req) { try { const { id, client } = await req.json(); await q`update bk_documents set client=${client || null} where id=${id}`; return Response.json({ ok: true }); } catch (e) { return err(e); } }
export async function DELETE(req) { try { const { id } = await req.json(); await q`delete from bk_documents where id=${id}`; return Response.json({ ok: true }); } catch (e) { return err(e); } }

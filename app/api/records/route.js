import { q, ensure } from "@/lib/db";
import { saveRecords, COLS } from "@/lib/save";
import { norm } from "@/lib/extract";
export const dynamic = "force-dynamic";
const err = (e) => Response.json({ error: e.message }, { status: 500 });
const LIST = ["id", "created_at", ...COLS.filter((c) => c !== "raw_text")].join(",");
export async function GET() { try { await ensure(); return Response.json(await q(`select ${LIST} from bk_documents order by id desc limit 1000`)); } catch (e) { return err(e); } }
export async function POST(req) {
  try { const b = await req.json(); Object.keys(b).forEach((k) => b[k] === "" && (b[k] = null)); await saveRecords([norm({ ...b, doc_type: "manual" })], "Manual entry", "manual"); return Response.json({ ok: true }); } catch (e) { return err(e); }
}
export async function PATCH(req) {
  try {
    const { id, ids, ...f } = await req.json();
    if (ids?.length && f.status) await q("update bk_documents set status=$1 where id = any($2::int[])", [f.status, ids]);
    else for (const k of ["client", "status", "direction"]) if (k in f) await q(`update bk_documents set ${k}=$1 where id=$2`, [f[k] || null, id]);
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}
export async function DELETE(req) { try { const { id } = await req.json(); await q`delete from bk_documents where id=${id}`; return Response.json({ ok: true }); } catch (e) { return err(e); } }

import { q, ensure } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET(req) {
  try {
    await ensure(); const id = new URL(req.url).searchParams.get("id");
    if (id) { const r = await q`select id,name,kind,pages,rows,content from bk_files where id=${+id}`; return r[0] ? Response.json(r[0]) : Response.json({ error: "File not found" }, { status: 404 }); }
    return Response.json(await q`select f.id,f.created_at,f.name,f.kind,f.pages,f.rows,f.email_id,f.source,f.client,f.struct_source,f.struct_error,(select count(*)::int from bk_documents d where d.file_id=f.id) records, e.subject, e.from_name, e.from_addr, e.received_at from bk_files f left join bk_emails e on e.id=f.email_id order by f.id desc limit 300`);
  } catch (e) { return Response.json({ error: e.message }, { status: 500 }); }
}

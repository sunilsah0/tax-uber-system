import { q, ensure } from "@/lib/db";
export const dynamic = "force-dynamic";
const err = (e) => Response.json({ error: e.message }, { status: 500 });
export async function GET() { try { await ensure(); return Response.json(await q`select * from bk_clients order by name`); } catch (e) { return err(e); } }
export async function POST(req) {
  try {
    await ensure(); const b = await req.json(); if (!b.name?.trim()) throw new Error("Client name is required");
    await q`insert into bk_clients(name,orgnr,form,emails,platforms,notes,vat_period) values(${b.name.trim()},${b.orgnr || null},${b.form || null},${(b.emails || "").trim()},${b.platforms || ""},${b.notes || ""},${b.vat_period || "quarterly"})
      on conflict (name) do update set orgnr=excluded.orgnr, form=excluded.form, emails=case when excluded.emails='' then bk_clients.emails else excluded.emails end, platforms=excluded.platforms, notes=excluded.notes, vat_period=excluded.vat_period`;
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}
export async function DELETE(req) { try { const { id } = await req.json(); await q`delete from bk_clients where id=${id}`; return Response.json({ ok: true }); } catch (e) { return err(e); } }

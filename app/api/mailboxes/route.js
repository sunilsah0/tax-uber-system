import { q, ensure } from "@/lib/db";
import { enc } from "@/lib/crypto";
import { connect } from "@/lib/mail";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const err = (e) => Response.json({ error: e.message || String(e) }, { status: 500 });
export async function GET() {
  try {
    await ensure(); const rows = await q`select id,label,host,username,active,last_sync from bk_mailboxes order by id`;
    const env = process.env.IMAP_USER ? [{ id: 0, label: "Default (.env)", host: process.env.IMAP_HOST || "imap.gmail.com", username: process.env.IMAP_USER, active: !rows.some((r) => r.active), last_sync: null }] : [];
    return Response.json([...env, ...rows]);
  } catch (e) { return err(e); }
}
export async function POST(req) {
  try {
    await ensure(); const b = await req.json();
    if (!b.host || !b.username || !b.password) throw new Error("Server, email and password are all required");
    try { await (await connect({ host: b.host.trim(), user: b.username.trim(), pass: b.password })).logout(); } catch (e) { throw new Error("Login failed: " + (e.responseText || e.message)); }
    if (b.test) return Response.json({ ok: true });
    const first = (await q`select count(*)::int n from bk_mailboxes`)[0].n === 0 && !process.env.IMAP_USER;
    await q`insert into bk_mailboxes(label,host,username,pass_enc,active) values(${b.label || b.username},${b.host.trim()},${b.username.trim()},${enc(b.password)},${first})`;
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}
export async function PATCH(req) { try { const { id } = await req.json(); await q`update bk_mailboxes set active=(id=${id})`; return Response.json({ ok: true }); } catch (e) { return err(e); } }
export async function DELETE(req) { try { const { id } = await req.json(); await q`delete from bk_mailboxes where id=${id}`; return Response.json({ ok: true }); } catch (e) { return err(e); } }

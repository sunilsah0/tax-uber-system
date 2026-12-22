import { q, ensure } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() { try { await ensure(); return Response.json(await q`select * from bk_emails order by coalesce(received_at, created_at) desc limit 300`); } catch (e) { return Response.json({ error: e.message }, { status: 500 }); } }

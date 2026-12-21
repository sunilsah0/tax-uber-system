import { groqModels } from "@/lib/extract";
export const dynamic = "force-dynamic";
export async function GET() { try { return Response.json(await groqModels()); } catch (e) { return Response.json({ error: e.message }, { status: 500 }); } }

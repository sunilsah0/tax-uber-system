import crypto from "crypto";
export async function POST(req) {
  const https = new URL(req.url).protocol === "https:" || req.headers.get("x-forwarded-proto") === "https";
  const { password } = await req.json(), pw = process.env.APP_PASSWORD;
  if (!pw || password !== pw) return Response.json({ error: "Wrong password" }, { status: 401 });
  const v = crypto.createHash("sha256").update(pw + "|skattebox|" + (process.env.APP_SECRET || "")).digest("hex");
  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json", "Set-Cookie": `sb_auth=${v}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${https ? "; Secure" : ""}` } });
}
export async function DELETE() { return new Response("{}", { headers: { "Set-Cookie": "sb_auth=; Path=/; Max-Age=0" } }); }

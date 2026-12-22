import { NextResponse } from "next/server";
async function sha(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
export async function middleware(req) {
  const pw = process.env.APP_PASSWORD, p = req.nextUrl.pathname;
  if (!pw || p === "/login" || p === "/api/login") return NextResponse.next();
  if (req.cookies.get("sb_auth")?.value === (await sha(pw + "|skattebox|" + (process.env.APP_SECRET || "")))) return NextResponse.next();
  return p.startsWith("/api/") ? NextResponse.json({ error: "Not logged in" }, { status: 401 }) : NextResponse.redirect(new URL("/login", req.url));
}
export const config = { matcher: ["/((?!_next|favicon.ico).*)"] };

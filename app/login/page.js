"use client";
import { useState } from "react";
export default function Login() {
  const [pw, setPw] = useState(""), [err, setErr] = useState("");
  const go = async (e) => { e.preventDefault(); const r = await fetch("/api/login", { method: "POST", body: JSON.stringify({ password: pw }) }); if (r.ok) location.href = "/"; else setErr("Wrong password"); };
  return (<main style={{ maxWidth: 340, margin: "120px auto", padding: 20 }}><h2>Skattebox</h2><form onSubmit={go}><input type="password" autoFocus placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ padding: 10, width: "100%", boxSizing: "border-box", marginBottom: 10 }} /><button style={{ background: "#0b6e4f", color: "#fff", border: 0, borderRadius: 8, padding: "10px 16px", fontWeight: 600 }}>Log in</button> <span style={{ color: "#b3261e" }}>{err}</span></form></main>);
}

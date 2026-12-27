"use client";
import { useEffect, useState, useCallback } from "react";
import { usePathname } from "next/navigation";
export const card = { background: "#fff", border: "1px solid #dcdad2", borderRadius: 12, padding: 16, marginBottom: 14 };
export const btn = { background: "#0b6e4f", color: "#fff", border: 0, borderRadius: 8, padding: "9px 14px", fontWeight: 600, cursor: "pointer", marginRight: 8, marginBottom: 6 };
export const btn2 = { ...btn, background: "#e8f3ee", color: "#0b6e4f" };
export const inp = { padding: 7, margin: 3, border: "1px solid #dcdad2", borderRadius: 8, width: 130, font: "inherit" };
export const mu = { color: "#6a726d", fontSize: 13 };
export const f2 = (v) => (v == null || v === "" || isNaN(v) ? "–" : Number(v).toLocaleString("sv-SE", { maximumFractionDigits: 0 }));
export async function api(url, opt) {
  const r = await fetch(url, opt), t = await r.text(); let j;
  try { j = JSON.parse(t); } catch { throw new Error(`Server error ${r.status}: ${t.slice(0, 140)}`); }
  if (!r.ok) throw new Error(j.error || "Error " + r.status);
  return j;
}
export const post = (url, body, method = "POST") => api(url, { method, body: JSON.stringify(body) });
export function useData() {
  const [d, setD] = useState({ rows: [], emails: [], clients: [], profiles: [], ready: false, error: "" }), [today, setToday] = useState("");
  const load = useCallback(async () => {
    try { const [rows, emails, clients, profiles] = await Promise.all([api("/api/records"), api("/api/emails"), api("/api/clients"), api("/api/taxprofile")]); setD({ rows, emails, clients, profiles, ready: true, error: "" }); }
    catch (e) { setD((x) => ({ ...x, ready: true, error: e.message })); }
  }, []);
  useEffect(() => { setToday(new Date().toISOString().slice(0, 10)); load(); }, [load]);
  return { ...d, today, load };
}
export function Nav() {
  const p = usePathname();
  if (p === "/login") return null;
  const L = [["/", "📥 Inbox & documents"], ["/convert", "🔁 Convert to Excel"], ["/dashboard", "📊 Dashboard"], ["/tax", "🧾 Tax & filing"]];
  return <div style={{ background: "#0b6e4f", padding: "0 16px", display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}><b style={{ color: "#fff", marginRight: 12 }}>Skattebox</b>{L.map(([h, l]) => <a key={h} href={h} style={{ color: "#fff", textDecoration: "none", padding: "11px 12px", fontWeight: 600, borderBottom: p === h ? "3px solid #fff" : "3px solid transparent", opacity: p === h ? 1 : 0.8 }}>{l}</a>)}</div>;
}
export const Pill = ({ t, c }) => <span style={{ border: `1px solid ${c}`, color: c, borderRadius: 99, padding: "1px 9px", fontSize: 12, whiteSpace: "nowrap" }}>{t}</span>;
export const STC = { ready: "#0b6e4f", "needs review": "#b4540a", "missing documents": "#b3261e", "no data": "#6a726d" };
// ---------- small SVG charts ----------
const COL = ["#0b6e4f", "#e0a030", "#3b6fb6", "#b3261e", "#7a5cc2", "#2a9d8f"];
export function Bars({ data, series, h = 190 }) {   // grouped vertical bars: data [{label, a, b}], series [{key,name,color}]
  const W = 520, pad = 34, max = Math.max(1, ...data.flatMap((d) => series.map((s) => d[s.key] || 0))), bw = (W - pad) / data.length, w = Math.max(4, (bw - 6) / series.length);
  return <svg viewBox={`0 0 ${W} ${h + 28}`} style={{ width: "100%" }}><text x="0" y="10" fontSize="10" fill="#6a726d">{f2(max)}</text>
    {data.map((d, i) => <g key={i}>{series.map((s, j) => { const v = d[s.key] || 0, bh = (v / max) * h; return <rect key={s.key} x={pad + i * bw + j * w} y={h - bh + 14} width={w - 1} height={bh} fill={s.color} rx="2"><title>{`${d.label} ${s.name}: ${f2(v)}`}</title></rect>; })}<text x={pad + i * bw + bw / 2 - 4} y={h + 26} fontSize="9" fill="#6a726d" textAnchor="middle">{d.label}</text></g>)}</svg>;
}
export function HBars({ rows, onClick, sel, legend }) {   // rows [{label, parts:[{v,color,name}]}]
  const max = Math.max(1, ...rows.map((r) => r.parts.reduce((a, p) => a + Math.max(0, p.v), 0)));
  return <div>{legend && <div style={{ ...mu, marginBottom: 6 }}>{legend.map((l) => <span key={l.name} style={{ marginRight: 12 }}><span style={{ color: l.color }}>■</span> {l.name}</span>)}</div>}
    {rows.map((r) => { const tot = r.parts.reduce((a, p) => a + Math.max(0, p.v), 0); return <div key={r.label} onClick={() => onClick && onClick(r.label)} style={{ margin: "7px 0", cursor: onClick ? "pointer" : "default", opacity: sel && sel !== r.label ? 0.4 : 1 }}>
      <div style={{ fontSize: 12, display: "flex", justifyContent: "space-between" }}><span>{r.label}</span><b>{f2(tot)}</b></div>
      <div style={{ display: "flex", height: 14, background: "#f1f0ec", borderRadius: 7, overflow: "hidden" }}>{r.parts.map((p, i) => <div key={i} title={`${p.name}: ${f2(p.v)}`} style={{ width: `${(Math.max(0, p.v) / max) * 100}%`, background: p.color }} />)}</div></div>; })}{!rows.length && <span style={mu}>No data</span>}</div>;
}
export function Donut({ parts }) {
  const tot = parts.reduce((a, p) => a + p.value, 0) || 1; let acc = 0; const r = 52, C = 2 * Math.PI * r;
  return <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}><svg viewBox="0 0 140 140" style={{ width: 150 }}><circle cx="70" cy="70" r={r} fill="none" stroke="#f1f0ec" strokeWidth="22" />
    {parts.map((p, i) => { const len = (p.value / tot) * C, el = <circle key={i} cx="70" cy="70" r={r} fill="none" stroke={p.color} strokeWidth="22" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)"><title>{`${p.label}: ${p.value}`}</title></circle>; acc += len; return el; })}
    <text x="70" y="75" textAnchor="middle" fontSize="20" fontWeight="700">{parts.reduce((a, p) => a + p.value, 0)}</text></svg>
    <div style={{ fontSize: 13 }}>{parts.map((p) => <div key={p.label}><span style={{ color: p.color }}>■</span> {p.label}: <b>{p.value}</b></div>)}</div></div>;
}
export function Line({ points, h = 150 }) {
  const W = 520, vals = points.map((p) => p.value), max = Math.max(1, ...vals, 0), min = Math.min(0, ...vals), rng = max - min || 1, x = (i) => 30 + (i * (W - 40)) / Math.max(1, points.length - 1), y = (v) => 12 + ((max - v) / rng) * h;
  return <svg viewBox={`0 0 ${W} ${h + 34}`} style={{ width: "100%" }}><line x1="30" x2={W - 10} y1={y(0)} y2={y(0)} stroke="#dcdad2" /><polyline fill="none" stroke="#0b6e4f" strokeWidth="2.5" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} />
    {points.map((p, i) => <g key={i}><circle cx={x(i)} cy={y(p.value)} r="3.5" fill="#0b6e4f"><title>{`${p.label}: ${f2(p.value)}`}</title></circle><text x={x(i)} y={h + 28} fontSize="9" textAnchor="middle" fill="#6a726d">{p.label}</text></g>)}</svg>;
}
export { COL };

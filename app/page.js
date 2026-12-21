"use client";
import { useEffect, useRef, useState } from "react";
const card = { background: "#fff", border: "1px solid #dcdad2", borderRadius: 12, padding: 16, marginBottom: 14 };
const btn = { background: "#0b6e4f", color: "#fff", border: 0, borderRadius: 8, padding: "9px 14px", fontWeight: 600, cursor: "pointer", marginRight: 8, marginBottom: 6 };
const btn2 = { ...btn, background: "#e8f3ee", color: "#0b6e4f" };
const inp = { padding: 7, margin: 3, border: "1px solid #dcdad2", borderRadius: 8, width: 120 };
const f2 = (v) => (v == null || v === "" ? "–" : Number(v).toLocaleString("sv-SE", { maximumFractionDigits: 2 }));
const MF = [["direction", "select"], ["client"], ["platform"], ["doc_date", "date"], ["net_amount", "number"], ["vat_amount", "number"], ["total_amount", "number"], ["trips", "number"], ["hours", "number"], ["fees", "number"], ["vendor"], ["category"]];
async function api(url, opt) {
  const r = await fetch(url, opt), t = await r.text(); let j;
  try { j = JSON.parse(t); } catch { throw new Error(`Server error ${r.status}: ${t.slice(0, 140)}`); }
  if (!r.ok) throw new Error(j.error || "Error " + r.status);
  return j;
}
async function shrink(f) {   // phone photos can be huge; Vercel allows ~4.5 MB per request
  if (!f.type.startsWith("image/") || f.size < 3e6) return f;
  const bmp = await createImageBitmap(f), s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new File([await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9))], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
export default function Home() {
  const [rows, setRows] = useState([]), [log, setLog] = useState([]), [busy, setBusy] = useState(""), [client, setClient] = useState(""), [auto, setAuto] = useState(false), [open, setOpen] = useState(null), [m, setM] = useState({ direction: "income" });
  const bz = useRef(false);
  const load = async () => { try { setRows(await api("/api/records")); } catch (e) { say(["✗ " + e.message]); } };
  const say = (l) => setLog((p) => [...l, ...p].slice(0, 14));
  const run = async (label, fn) => { if (bz.current) return; bz.current = true; setBusy(label); try { say((await fn()).log || []); } catch (e) { say(["✗ " + e.message]); } bz.current = false; setBusy(""); load(); };
  useEffect(() => { load(); }, []);
  const sync = () => run("Reading mailbox (can take up to a minute)…", () => api("/api/sync", { method: "POST" }));
  useEffect(() => { if (!auto) return; const t = setInterval(sync, 30000); return () => clearInterval(t); }, [auto]);
  const upload = (e) => { const files = [...e.target.files]; e.target.value = ""; run("Reading documents…", async () => { const out = []; for (const f of files) { const fd = new FormData(); fd.append("files", await shrink(f)); fd.append("client", client); try { out.push(...(await api("/api/upload", { method: "POST", body: fd })).log); } catch (er) { out.push(`✗ ${f.name}: ${er.message}`); } } return { log: out }; }); };
  const add = () => run("Saving…", async () => { await api("/api/records", { method: "POST", body: JSON.stringify(m) }); return { log: ["✓ Record added"] }; });
  const dl = async (set) => { try { const r = await fetch("/api/export?set=" + set); if (!r.ok) throw new Error((await r.json()).error); const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = `skattebox-${set}.${set === "csv" ? "csv" : "xlsx"}`; a.click(); } catch (e) { say(["✗ Export: " + e.message]); } };
  const S = (dir, k) => rows.filter((r) => r.direction === dir).reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const K = [["Income (net)", S("income", "net_amount")], ["Output VAT", S("income", "vat_amount")], ["Expenses (net)", S("expense", "net_amount")], ["Input VAT", S("expense", "vat_amount")], ["VAT to pay", S("income", "vat_amount") - S("expense", "vat_amount")], ["Result", S("income", "net_amount") - S("expense", "net_amount")]];
  return (<main style={{ maxWidth: 1150, margin: "auto", padding: 20 }}>
    <h1 style={{ marginBottom: 4 }}>Skattebox <small style={{ color: "#0b6e4f", fontSize: 14 }}>driver tax data extractor</small></h1>
    <p style={{ color: "#6a726d", marginTop: 0 }}>Reads client emails and documents (PDF, image, xlsx, csv, text) and prepares earnings, expenses and VAT for tax filing.</p>
    <div style={card}><b>1. Email inbox</b> – clients send documents to the connected mailbox<br /><br />
      <button style={btn} disabled={!!busy} onClick={sync}>⚡ Fetch &amp; extract new emails</button>
      <label><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> auto-check every 30 s while this page is open</label></div>
    <div style={card}><b>2. Upload documents</b> <input style={{ ...inp, width: 170 }} placeholder="Client (optional)" value={client} onChange={(e) => setClient(e.target.value)} /> <input type="file" multiple disabled={!!busy} accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.csv,.txt" onChange={upload} />
      <div style={{ color: "#6a726d", fontSize: 13 }}>Photos and scanned PDFs are read with built-in OCR (Swedish + English). Receipts without a client name stay “unassigned” until you type a client in the table.</div></div>
    <div style={card}><b>3. Manual entry</b><br />{MF.map(([k, t]) => t === "select" ? <select key={k} style={inp} onChange={(e) => setM({ ...m, [k]: e.target.value })}><option>income</option><option>expense</option></select> : <input key={k} style={inp} type={t || "text"} step="any" placeholder={k.replace("_", " ")} onChange={(e) => setM({ ...m, [k]: e.target.value })} />)}<button style={btn} onClick={add}>Add</button></div>
    {busy && <p>⏳ {busy}</p>}
    {log.map((l, i) => <div key={i} style={{ color: l.startsWith("✗") ? "#b3261e" : "#1d2320", fontSize: 14 }}>{l}</div>)}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, margin: "14px 0" }}>{K.map(([l, v]) => <div key={l} style={{ ...card, marginBottom: 0, padding: 12 }}><span style={{ color: "#6a726d", fontSize: 13 }}>{l}</span><b style={{ display: "block", fontSize: 20 }}>{f2(v)}</b></div>)}</div>
    <div style={card}><b>Export:</b> <button style={btn2} onClick={() => dl("email")}>Email data (.xlsx)</button><button style={btn2} onClick={() => dl("manual")}>Uploads &amp; manual (.xlsx)</button><button style={btn2} onClick={() => dl("all")}>Tax report per client (.xlsx)</button><button style={btn2} onClick={() => dl("csv")}>All (.csv)</button></div>
    <div style={{ ...card, overflowX: "auto" }}>{rows.length ? <table cellPadding={6} style={{ borderCollapse: "collapse", fontSize: 13, whiteSpace: "nowrap", width: "100%" }}><thead><tr style={{ textAlign: "left", color: "#6a726d" }}>{["", "Dir", "Type", "Doc no", "Date", "Client (editable)", "Platform", "Issuer / vendor", "Net", "VAT", "Total", "Source", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => [<tr key={r.id} style={{ borderTop: "1px solid #eee" }}>
        <td><a href="#" onClick={(e) => { e.preventDefault(); setOpen(open === r.id ? null : r.id); }}>{open === r.id ? "▾" : "▸"}</a></td><td>{r.direction}</td><td>{r.doc_type}</td><td>{r.doc_number || "–"}</td><td>{r.doc_date || "–"}</td>
        <td><input style={{ ...inp, width: 150, margin: 0 }} defaultValue={r.client || ""} placeholder="assign client" onBlur={async (e) => { if (e.target.value !== (r.client || "")) { await api("/api/records", { method: "PATCH", body: JSON.stringify({ id: r.id, client: e.target.value }) }); load(); } }} /></td>
        <td>{r.platform || "–"}</td><td>{r.vendor || r.issuer || "–"}</td><td align="right">{f2(r.net_amount)}</td><td align="right">{f2(r.vat_amount)}</td><td align="right"><b>{f2(r.total_amount)}</b></td><td style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>{r.source}</td>
        <td><a href="#" onClick={async (e) => { e.preventDefault(); await api("/api/records", { method: "DELETE", body: JSON.stringify({ id: r.id }) }); load(); }}>✕</a></td></tr>,
        open === r.id && <tr key={r.id + "d"}><td colSpan={13} style={{ background: "#f6f5f1", whiteSpace: "normal" }}>
          {Object.entries(r).filter(([k, v]) => v != null && v !== "" && !["items", "id", "created_at"].includes(k)).map(([k, v]) => <span key={k} style={{ display: "inline-block", marginRight: 16 }}><span style={{ color: "#6a726d" }}>{k}:</span> {String(v)}</span>)}
          {r.items?.length > 0 && <table cellPadding={4} style={{ marginTop: 8, fontSize: 12 }}><tbody>{r.items.map((i, x) => <tr key={x}><td>{i.date}</td><td>{i.description}</td><td>{i.qty}</td><td>{i.vat_rate}%</td><td>VAT {f2(i.vat_amount)}</td><td>Net {f2(i.net_amount)}</td></tr>)}</tbody></table>}</td></tr>])}</tbody></table> : <span style={{ color: "#6a726d" }}>No records yet. Fetch emails, upload a document or add one manually.</span>}</div>
    <p style={{ color: "#6a726d", fontSize: 13 }}>Always review extracted numbers before filing. Test data only until you add login.</p>
  </main>);
}

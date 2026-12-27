"use client";
import { useEffect, useState } from "react";
import { card, btn, btn2, inp, mu, api, post } from "@/components/shared";
async function download(url, fallback) {
  const r = await fetch(url); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Download failed");
  const cd = r.headers.get("content-disposition") || "", m = cd.match(/filename\*=UTF-8''([^;]+)/) || cd.match(/filename="([^"]+)"/), a = document.createElement("a");
  a.href = URL.createObjectURL(await r.blob()); a.download = m ? decodeURIComponent(m[1]) : fallback; a.click();
}
async function shrink(f) {
  if (!f.type.startsWith("image/") || f.size < 3e6) return f;
  const bmp = await createImageBitmap(f), s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return new File([await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9))], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
export default function Convert() {
  const [files, setFiles] = useState([]), [log, setLog] = useState([]), [busy, setBusy] = useState(""), [q, setQ] = useState(""), [error, setError] = useState("");
  const say = (l) => setLog((p) => [...l, ...p].slice(0, 16));
  const load = async () => { try { setFiles(await api("/api/files")); } catch (e) { setError(e.message); } };
  useEffect(() => { load(); }, []);
  const run = async (label, fn) => { if (busy) return; setBusy(label); try { say(await fn()); } catch (e) { say(["✗ " + e.message]); } setBusy(""); load(); };
  const upload = (e) => { const fl = [...e.target.files]; e.target.value = ""; run("Converting…", async () => { const out = []; for (const x of fl) { const fd = new FormData(); fd.append("files", await shrink(x)); fd.append("mode", "convert"); try { out.push(...(await api("/api/upload", { method: "POST", body: fd })).log); } catch (er) { out.push(`✗ ${x.name}: ${er.message}`); } } return out; }); };
  const fetchMail = () => run("Reading mailbox and converting attachments (up to a minute)…", async () => (await post("/api/sync", { mode: "convert" })).log);
  const dl = async (url, fb) => { try { await download(url, fb); } catch (e) { say(["✗ " + e.message]); } };
  const shown = files.filter((f) => !q || JSON.stringify([f.name, f.subject, f.from_addr, f.from_name]).toLowerCase().includes(q.toLowerCase()));
  const groups = {}; shown.forEach((f) => { const k = f.email_id ? "e" + f.email_id : "uploads"; (groups[k] ??= { email: f.email_id ? f : null, items: [] }).items.push(f); });
  const list = Object.entries(groups).sort((a, b) => (a[0] === "uploads") - (b[0] === "uploads") || Math.max(...b[1].items.map((x) => x.id)) - Math.max(...a[1].items.map((x) => x.id)));
  return (<main suppressHydrationWarning style={{ maxWidth: 1000, margin: "auto", padding: 20 }}>
    <h1 style={{ margin: "0 0 4px" }}>Convert documents to Excel</h1>
    <p style={mu}>PDF, photos, scans, Word (.docx), HTML, text and spreadsheets become Excel files that look like the original: every page, every table, all text, Swedish as printed. Each file gets its own Excel file. Nothing is calculated.</p>
    <div style={card}><b>1. Upload files</b><br /><input type="file" multiple disabled={!!busy} accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.gif,.bmp,.xlsx,.xls,.ods,.csv,.txt,.docx,.html,.htm" onChange={upload} style={{ margin: "8px 0" }} /><div style={mu}>You can choose many files at once. Photos and scanned pages are read with OCR (Swedish and English).</div></div>
    <div style={card}><b>2. From the connected mailbox</b><br /><button style={{ ...btn, marginTop: 8 }} disabled={!!busy} onClick={fetchMail}>📥 Fetch new emails &amp; convert every attachment</button><span style={mu}>Each attachment becomes its own Excel file. If time runs out, click again to continue. Mailbox is set on the main page (Mailboxes tab).</span></div>
    {busy && <p>⏳ {busy}</p>}{error && <p style={{ color: "#b3261e" }}>✗ {error}</p>}
    {log.map((l, i) => <div key={i} style={{ color: l.startsWith("✗") ? "#b3261e" : "#1d2320", fontSize: 14 }}>{l}</div>)}
    <div style={{ ...card, marginTop: 14 }}><b>Converted files</b> <input style={{ ...inp, width: 220 }} placeholder="Search file, sender, subject…" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.map(([k, g]) => <div key={k} style={{ borderTop: "1px solid #eee", marginTop: 10, paddingTop: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}><b>{g.email ? `✉️ ${g.email.subject || "(no subject)"}` : "📎 Uploaded files"}</b>
          <span><span style={mu}>{g.email ? `${g.email.from_name || ""} ${g.email.from_addr || ""} ${g.email.received_at ? "· " + String(g.email.received_at).slice(0, 10) : ""}` : ""}</span> {g.items.length > 1 && <button style={btn2} onClick={() => dl(`/api/export?convert=${g.items.map((x) => x.id).join(",")}&zip=1`, "skattebox-excel-files.zip")}>⬇ All {g.items.length} as ZIP</button>}</span></div>
        {g.items.map((f) => <div key={f.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "6px 0 6px 14px", fontSize: 14 }}><span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{f.name} <span style={mu}>· {f.pages} page(s), {f.rows} rows</span></span><button style={btn2} onClick={() => dl(`/api/export?convert=${f.id}`, "document.xlsx")}>⬇ Excel</button></div>)}</div>)}
      {!list.length && <p style={mu}>Nothing converted yet.</p>}</div>
  </main>);
}

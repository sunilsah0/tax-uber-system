"use client";
import { useState } from "react";
import { useData, card, inp, mu, f2, Pill, STC, Bars, HBars, Donut, Line, COL } from "@/components/shared";
import { clientTax, deadlines } from "@/lib/tax";
import { coverage, missingIncome } from "@/lib/coverage";
const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const Kpi = ({ l, v, s, c }) => <div style={{ ...card, marginBottom: 0, padding: 14 }}><span style={mu}>{l}</span><b style={{ display: "block", fontSize: 24, color: c || "#1d2320" }}>{v}</b>{s && <span style={mu}>{s}</span>}</div>;
const Panel = ({ t, children, s }) => <div style={{ ...card, marginBottom: 0 }}><b>{t}</b>{s && <div style={mu}>{s}</div>}<div style={{ marginTop: 8 }}>{children}</div></div>;
export default function Dashboard() {
  const { rows, emails, clients, profiles, ready, error, today } = useData(), [yearSel, setYear] = useState(""), [sel, setSel] = useState("");
  if (!today || !ready) return <main style={{ padding: 20 }}>Loading…</main>;
  const years = [...new Set([...rows.map((r) => String(r.doc_date || r.period_end || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)), today.slice(0, 4)])].sort().reverse(), year = +(yearSel || today.slice(0, 4));
  const names = [...new Set([...clients.map((c) => c.name), ...rows.map((r) => r.client).filter(Boolean)])].sort();
  const per = names.map((n) => {
    const c = clients.find((x) => x.name === n) || { name: n }, pr = profiles.find((p) => p.client === n && p.year === year) || {}, ct = clientTax(rows, n, year, pr, c.form);
    const miss = year === +today.slice(0, 4) ? missingIncome(coverage(rows, emails, n, today.slice(0, 7)).map, today).length : 0;
    const last = rows.filter((r) => r.client === n).map((r) => r.doc_date || r.period_end || "").sort().pop() || "", dl = deadlines({ ...c, form: c.form || (ct.isAB ? "AB" : "") }, today, 3);
    return { n, c, ct, miss, last, dl, hasProfile: !!profiles.find((p) => p.client === n && p.year === year), status: !ct.count ? "no data" : miss > 0 ? "missing documents" : ct.review > 0 ? "needs review" : "ready" };
  });
  const view = sel ? per.filter((x) => x.n === sel) : per, vrows = rows.filter((r) => (!sel || r.client === sel) && String(r.doc_date || r.period_end || "").startsWith(String(year)));
  const sum = (k) => view.reduce((a, x) => a + k(x), 0), tax = sum((x) => x.ct.est.total), vat = sum((x) => x.ct.vatToPay);
  const monthly = MON.map((m, i) => { const mm = String(i + 1).padStart(2, "0"), d = vrows.filter((r) => String(r.doc_date || r.period_end).slice(5, 7) === mm); const s = (dir, k) => d.filter((r) => r.direction === dir).reduce((a, r) => a + (+r[k] || 0), 0); return { label: m, income: s("income", "net_amount"), expense: s("expense", "net_amount"), vat: s("income", "vat_amount") - s("expense", "vat_amount") }; });
  const tasks = [];
  per.forEach((x) => { if (x.ct.review) tasks.push([x.n, `${x.ct.review} document(s) need review`, "#b4540a"]); if (x.miss) tasks.push([x.n, `${x.miss} day(s) this month without an income document`, "#b3261e"]); if (x.ct.count && !x.hasProfile) tasks.push([x.n, "Tax profile not filled in (salary, F-skatt paid…)", "#6a726d"]); });
  const unassigned = rows.filter((r) => !r.client).length; if (unassigned) tasks.push(["(unassigned)", `${unassigned} document(s) have no client`, "#b3261e"]);
  const dls = per.flatMap((x) => x.dl.map((d) => ({ ...d, client: x.n, left: dayDiff(today, d.date) }))).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10);
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: 14, marginBottom: 14 };
  return (<main suppressHydrationWarning style={{ maxWidth: 1250, margin: "auto", padding: 20 }}>
    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", alignItems: "center" }}><h1 style={{ margin: 0 }}>Client dashboard</h1><div><select style={inp} value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select><select style={{ ...inp, width: 180 }} value={sel} onChange={(e) => setSel(e.target.value)}><option value="">All clients</option>{names.map((n) => <option key={n}>{n}</option>)}</select></div></div>
    <p style={mu}>Income year {year}. Click a client bar or table row to filter everything. Tax numbers are estimates (see Tax &amp; filing for assumptions).</p>
    {error && <p style={{ color: "#b3261e" }}>✗ {error}</p>}
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 14 }}>
      <Kpi l="Income (net)" v={f2(sum((x) => x.ct.income))} s={`${view.length} client(s)`} /><Kpi l="Expenses (net)" v={f2(sum((x) => x.ct.expenses))} /><Kpi l="Profit" v={f2(sum((x) => x.ct.profit))} c="#0b6e4f" />
      <Kpi l="VAT to pay" v={f2(vat)} s="output − input" c={vat > 0 ? "#b4540a" : "#0b6e4f"} /><Kpi l="Est. tax + avgifter" v={f2(tax)} s="income tax, egenavgifter or bolagsskatt" c="#b3261e" />
      <Kpi l="Need review" v={sum((x) => x.ct.review)} s="documents" c="#b4540a" /><Kpi l="Clients to chase" v={per.filter((x) => x.status === "missing documents" || x.status === "no data").length} s={`of ${per.length}`} c="#b3261e" /><Kpi l="Next deadline" v={dls[0] ? `${dls[0].left} days` : "–"} s={dls[0] ? `${dls[0].date} · ${dls[0].label}` : ""} /></div>
    <div style={grid}>
      <Panel t="Income vs expenses per month"><Bars data={monthly} series={[{ key: "income", name: "Income", color: COL[0] }, { key: "expense", name: "Expenses", color: COL[1] }]} /><div style={mu}><span style={{ color: COL[0] }}>■</span> income <span style={{ color: COL[1] }}>■</span> expenses</div></Panel>
      <Panel t="VAT to pay per month" s="output VAT minus input VAT"><Line points={monthly.map((m) => ({ label: m.label, value: Math.round(m.vat) }))} /></Panel>
      <Panel t="Income per client" s="click to filter"><HBars sel={sel} onClick={(n) => setSel(sel === n ? "" : n)} rows={per.filter((x) => x.ct.income > 0).map((x) => ({ label: x.n, parts: [{ v: x.ct.income, color: COL[0], name: "Income" }] }))} /></Panel>
      <Panel t="Estimated tax burden per client" s="egenavgifter / income tax or bolagsskatt / VAT"><HBars sel={sel} onClick={(n) => setSel(sel === n ? "" : n)} legend={[{ name: "Egenavgifter", color: COL[0] }, { name: "Income tax / bolagsskatt", color: COL[1] }, { name: "VAT to pay", color: COL[2] }]} rows={per.filter((x) => x.ct.count).map((x) => ({ label: x.n, parts: [{ v: x.ct.est.egen, color: COL[0], name: "Egenavgifter" }, { v: x.ct.est.incomeTax, color: COL[1], name: "Income tax" }, { v: x.ct.vatToPay, color: COL[2], name: "VAT" }] }))} /></Panel>
      <Panel t="Document status"><Donut parts={[{ label: "Approved", value: vrows.filter((r) => r.status === "approved").length, color: COL[0] }, { label: "Needs review", value: vrows.filter((r) => r.status !== "approved").length, color: COL[1] }, { label: "No client", value: vrows.filter((r) => !r.client).length, color: COL[3] }]} /></Panel>
      <Panel t="Client status"><Donut parts={["ready", "needs review", "missing documents", "no data"].map((s) => ({ label: s, value: per.filter((x) => x.status === s).length, color: STC[s] }))} /></Panel></div>
    <div style={grid}>
      <Panel t="Pending tasks">{tasks.length ? tasks.map(([n, t, c], i) => <div key={i} style={{ padding: "5px 0", borderBottom: "1px solid #eee", fontSize: 14 }}><span style={{ color: c }}>●</span> <b>{n}</b> – {t}</div>) : <span style={mu}>Nothing pending 🎉</span>}</Panel>
      <Panel t="Upcoming deadlines" s="from Skatteverket's 2027 pattern – confirm exact dates on skatteverket.se">{dls.map((d, i) => <div key={i} style={{ padding: "5px 0", borderBottom: "1px solid #eee", fontSize: 14, display: "flex", justifyContent: "space-between", gap: 8 }}><span><b>{d.date}</b> {d.label} <span style={mu}>· {d.client}</span></span><Pill t={`${d.left} d`} c={d.left < 14 ? "#b3261e" : d.left < 45 ? "#b4540a" : "#0b6e4f"} /></div>)}{!dls.length && <span style={mu}>No clients yet</span>}</Panel></div>
    <div style={{ ...card, overflowX: "auto" }}><b>Clients</b><table cellPadding={7} style={{ borderCollapse: "collapse", fontSize: 13, width: "100%", whiteSpace: "nowrap", marginTop: 6 }}><thead><tr style={{ textAlign: "left", color: "#6a726d" }}>{["Client", "Form", "Status", "Income", "Expenses", "Profit", "VAT to pay", "Est. tax", "To review", "Missing days", "Last doc", "Next deadline", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{per.map((x) => <tr key={x.n} onClick={() => setSel(sel === x.n ? "" : x.n)} style={{ borderTop: "1px solid #eee", cursor: "pointer", background: sel === x.n ? "#e8f3ee" : "transparent" }}><td><b>{x.n}</b></td><td>{x.ct.isAB ? "AB" : "EF"}</td><td><Pill t={x.status} c={STC[x.status]} /></td><td align="right">{f2(x.ct.income)}</td><td align="right">{f2(x.ct.expenses)}</td><td align="right">{f2(x.ct.profit)}</td><td align="right">{f2(x.ct.vatToPay)}</td><td align="right"><b>{f2(x.ct.est.total)}</b></td><td align="center">{x.ct.review}</td><td align="center" style={{ color: x.miss ? "#b3261e" : "inherit" }}>{x.miss}</td><td>{x.last || "–"}</td><td>{x.dl[0] ? `${x.dl[0].date} ${x.dl[0].kind}` : "–"}</td><td><a href={`/tax?client=${encodeURIComponent(x.n)}&year=${year}`} onClick={(e) => e.stopPropagation()}>Tax &amp; filing →</a></td></tr>)}</tbody></table>{!per.length && <p style={mu}>No clients yet. Process some documents first.</p>}</div>
  </main>);
}

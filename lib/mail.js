import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { q, ensure } from "./db";
import { dec } from "./crypto";
import { extractFile, fromText } from "./extract";
import { saveRecords } from "./save";
const REL = /uber|foodora|bolt|wolt|earning|income|intäkt|inkomst|invoice|faktura|kvitto|receipt|moms|vat|statement|utbetalning|kostnad|expense|reimburs|ersättning/i;
const ACC = /pdf|image|sheet|excel|csv|text\/plain|\.(pdf|png|jpe?g|webp|xlsx?|csv|txt)$/i;
export async function getBox(id) {
  await ensure();
  const r = id ? await q`select * from bk_mailboxes where id=${id}` : await q`select * from bk_mailboxes where active order by id limit 1`;
  if (r[0]) return { id: r[0].id, label: r[0].label, host: r[0].host, user: r[0].username, pass: dec(r[0].pass_enc) };
  if (process.env.IMAP_USER) return { id: 0, label: "Default (.env)", host: process.env.IMAP_HOST || "imap.gmail.com", user: process.env.IMAP_USER, pass: process.env.IMAP_PASS };
  return null;
}
export async function connect(b) {
  const c = new ImapFlow({ host: b.host, port: 993, secure: true, logger: false, auth: { user: b.user, pass: b.pass } });
  c.on("error", () => {}); await c.connect(); return c;
}
export async function syncBox(b, limit = 4) {
  const c = await connect(b), log = [], lock = await c.getMailboxLock("INBOX");
  try {
    const clients = await q`select name, emails from bk_clients`;
    const uids = (await c.search({ seen: false }, { uid: true })).slice(0, limit);
    for (const uid of uids) {
      const mail = await simpleParser((await c.fetchOne(uid, { source: true }, { uid: true })).source);
      const subj = mail.subject || "(no subject)", fa = mail.from?.value?.[0] || {}, addr = (fa.address || "").toLowerCase(), sender = fa.name || addr || null;
      const known = clients.find((cl) => (cl.emails || "").toLowerCase().split(/[,;\s]+/).filter(Boolean).includes(addr));
      const ins = await q`insert into bk_emails(mailbox_id,message_id,from_name,from_addr,subject,received_at,n_attach,status,client)
        values(${b.id},${mail.messageId || "uid-" + uid},${fa.name || null},${addr},${subj},${mail.date || null},${mail.attachments.length},'processing',${known?.name || null})
        on conflict (mailbox_id,message_id) do nothing returning id`;
      await c.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
      if (!ins.length) continue;
      const eid = ins[0].id, body = (mail.text || "").trim(), jobs = [];
      const atts = mail.attachments.filter((a) => a.size > 3000 && ACC.test(`${a.contentType} ${a.filename}`) && !(a.contentDisposition === "inline" && a.size < 30000));
      const relevant = REL.test(subj + " " + body) && body.length > 40, bulk = mail.headers.has("list-unsubscribe") || /no-?reply|newsletter|notification|mailer-daemon/i.test(addr);
      let status = "processed", reason = null, saved = 0;
      if (!atts.length && (!relevant || (bulk && !known))) { status = "skipped"; reason = bulk && !known ? "Automated / newsletter sender, no document attached" : "No attachment and no invoice / earnings keywords"; log.push(`– ${subj}: skipped (${reason})`); }
      else {
        if (relevant) jobs.push(["email body", () => fromText(`Subject: ${subj}\nFrom: ${mail.from?.text}\n${body}`)]);
        for (const a of atts) jobs.push([a.filename || "attachment", () => extractFile(a.filename || "file", a.contentType, a.content)]);
        let ok = 0; const errs = [];
        for (const [label, run] of jobs) {
          try { const rows = await run(); rows.forEach((r) => (r.client ||= known?.name || sender)); const s = await saveRecords(rows, `Email "${subj}" – ${label}`, "email", eid); saved += s.saved; ok++; log.push(`✓ ${subj} / ${label}: ${s.text}`); }
          catch (e) { errs.push(`${label}: ${e.message}`); log.push(`✗ ${subj} / ${label}: ${e.message}`); }
        }
        status = errs.length && !ok ? "error" : errs.length ? "partial" : "processed"; reason = errs.join(" | ").slice(0, 500) || null;
      }
      await q`update bk_emails set status=${status}, reason=${reason}, docs=${saved} where id=${eid}`;
    }
    if (!uids.length) log.push("No new unread emails.");
  } finally { lock.release(); await c.logout(); }
  if (b.id) await q`update bk_mailboxes set last_sync=now() where id=${b.id}`;
  return log;
}

import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { q, ensure } from "./db";
import { dec } from "./crypto";
import { ingest } from "./ingest";
const REL = /uber|foodora|bolt|wolt|earning|income|intäkt|inkomst|invoice|faktura|kvitto|receipt|moms|vat|statement|utbetalning|kostnad|expense|reimburs|ersättning/i;
const ACC = /pdf|image|sheet|excel|csv|text\/plain|wordprocessingml|opendocument\.spreadsheet|html|\.(pdf|png|jpe?g|webp|tiff?|gif|bmp|xlsx?|ods|csv|txt|docx|html?)$/i;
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
export async function syncBox(b, limit = 4, convert = false) {
  const t0 = Date.now(), BUDGET = 46000, c = await connect(b), log = [], lock = await c.getMailboxLock("INBOX");
  try {
    const clients = await q`select name, emails from bk_clients`;
    const uids = (await c.search({ seen: false }, { uid: true })).slice(0, limit);
    for (const uid of uids) {
      if (Date.now() - t0 > BUDGET) { log.push("⏳ Time limit reached - click Fetch again to continue with the remaining emails."); break; }
      const mail = await simpleParser((await c.fetchOne(uid, { source: true }, { uid: true })).source);
      const subj = mail.subject || "(no subject)", fa = mail.from?.value?.[0] || {}, addr = (fa.address || "").toLowerCase(), sender = fa.name || addr || null, mid = mail.messageId || "uid-" + uid;
      const known = clients.find((cl) => (cl.emails || "").toLowerCase().split(/[,;\s]+/).filter(Boolean).includes(addr)), who = known?.name || sender;
      await q`insert into bk_emails(mailbox_id,message_id,from_name,from_addr,subject,received_at,n_attach,status,client) values(${b.id},${mid},${fa.name || null},${addr},${subj},${mail.date || null},${mail.attachments.length},'processing',${known?.name || null}) on conflict (mailbox_id,message_id) do nothing`;
      const em = (await q`select id,status from bk_emails where mailbox_id=${b.id} and message_id=${mid}`)[0];
      if (em.status !== "processing") { await c.messageFlagsAdd(uid, ["\\Seen"], { uid: true }); continue; }
      const body = (mail.text || "").trim(), jobs = [];
      const atts = mail.attachments.filter((a) => a.size > (convert ? 1500 : 3000) && ACC.test(`${a.contentType} ${a.filename}`) && !(a.contentDisposition === "inline" && a.size < 30000));
      const relevant = (REL.test(subj + " " + body) || (convert && /\d{4,}/.test(body))) && body.length > 40, bulk = mail.headers.has("list-unsubscribe") || /no-?reply|newsletter|notification|mailer-daemon/i.test(addr);
      let status = "processed", reason = null, saved = 0, done = true;
      if (!atts.length && (!relevant || (bulk && !known))) { status = "skipped"; reason = bulk && !known ? "Automated / newsletter sender, no document attached" : convert ? "No attachment and no text to convert" : "No attachment and no invoice / earnings keywords"; log.push(`– ${subj}: skipped (${reason})`); }
      else {
        if (relevant) jobs.push([`Email text: ${subj}`, "text/plain", Buffer.from(`Subject: ${subj}\nFrom: ${mail.from?.text}\n\n${body}`)]);
        for (const a of atts) jobs.push([a.filename || "attachment", a.contentType, a.content]);
        const errs = []; let ok = 0;
        for (const [name, type, buf] of jobs) {
          if (Date.now() - t0 > BUDGET) { done = false; break; }
          try { const r = await ingest({ name, type, buf, emailId: em.id, client: who, source: `Email "${subj}" – ${name}`, kind: "email", convertOnly: convert }); saved += r.saved; ok++; log.push(`✓ ${subj} / ${name}: ${r.text}`); }
          catch (e) { errs.push(`${name}: ${e.message}`); log.push(`✗ ${subj} / ${name}: ${e.message}`); }
        }
        status = !done ? "processing" : errs.length && !ok ? "error" : errs.length ? "partial" : "processed"; reason = !done ? "Time limit - click Fetch again to finish the remaining attachments" : errs.join(" | ").slice(0, 500) || null;
      }
      const tot = (await q`select count(*)::int n from bk_documents where email_id=${em.id}`)[0].n;
      await q`update bk_emails set status=${status}, reason=${reason}, docs=${tot} where id=${em.id}`;
      if (done) await c.messageFlagsAdd(uid, ["\\Seen"], { uid: true }); else { log.push(`⏳ ${subj}: more attachments left - click Fetch again.`); break; }
    }
    if (!uids.length) log.push("No new unread emails.");
  } finally { lock.release(); await c.logout(); }
  if (b.id) await q`update bk_mailboxes set last_sync=now() where id=${b.id}`;
  return log;
}

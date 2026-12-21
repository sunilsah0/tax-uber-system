import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { ensure } from "@/lib/db";
import { extractFile, fromText } from "@/lib/extract";
import { saveRecords } from "@/lib/save";
export const maxDuration = 60;
const REL = /uber|foodora|bolt|wolt|earning|income|intäkt|invoice|faktura|kvitto|receipt|moms|vat|statement/i;
export async function POST() {
  try {
    await ensure();
    const c = new ImapFlow({ host: process.env.IMAP_HOST || "imap.gmail.com", port: 993, secure: true, logger: false, auth: { user: process.env.IMAP_USER, pass: process.env.IMAP_PASS } });
    const log = [];
    await c.connect();
    const lock = await c.getMailboxLock("INBOX");
    try {
      const uids = (await c.search({ seen: false }, { uid: true })).slice(0, 4);
      for (const uid of uids) {
        const m = await c.fetchOne(uid, { source: true }, { uid: true });
        const mail = await simpleParser(m.source);
        const subj = mail.subject || "(no subject)", sender = mail.from?.value?.[0]?.name || mail.from?.value?.[0]?.address || null;
        const jobs = [];
        if (REL.test(subj + " " + (mail.text || "")) && (mail.text || "").trim().length > 40) jobs.push(["email body", () => fromText(`Subject: ${subj}\nFrom: ${mail.from?.text}\n${mail.text}`)]);
        for (const a of mail.attachments) if (a.size > 3000 && /pdf|image|sheet|excel|csv|text|\.(pdf|png|jpe?g|xlsx?|csv|txt)$/i.test(`${a.contentType} ${a.filename}`)) jobs.push([a.filename || "attachment", () => extractFile(a.filename || "file", a.contentType, a.content)]);
        if (!jobs.length) log.push(`– ${subj}: nothing to read`);
        for (const [label, run] of jobs) {
          try { const rows = await run(); rows.forEach((r) => (r.client ||= sender)); log.push(`✓ ${subj} / ${label}: ${await saveRecords(rows, `Email "${subj}" – ${label}`, "email")}`); }
          catch (e) { log.push(`✗ ${subj} / ${label}: ${e.message}`); }
        }
        await c.messageFlagsAdd(uid, ["\\Seen"], { uid: true });
      }
      if (!uids.length) log.push("No new unread emails.");
    } finally { lock.release(); await c.logout(); }
    return Response.json({ log });
  } catch (e) { return Response.json({ error: "Mailbox: " + e.message }, { status: 500 }); }
}

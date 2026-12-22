# Skattebox – bookkeeping inbox for accountants (Sweden)
Stack: Next.js (Vercel) · Neon Postgres · Groq (text AI) · built-in OCR (Tesseract, Swedish + English) · any IMAP mailbox

## Setup (about 20 minutes)
1. **Neon** – neon.tech → new project (choose an EU region) → copy the connection string → `DATABASE_URL`.
2. **Groq** – console.groq.com → API Keys → `GROQ_API_KEY`.
3. **Security** – choose `APP_PASSWORD` (login for the whole app) and `APP_SECRET` (long random text; encrypts mailbox passwords).
4. **Mailboxes** – add them inside the app (Mailboxes tab) with an app password. Optional: default mailbox via `IMAP_HOST`, `IMAP_USER`, `IMAP_PASS`.
5. `cp .env.example .env.local`, fill it in, `npm install`, `npm run dev` → http://localhost:3000
6. **Live**: push to GitHub → vercel.com → Import → add the same variables → Deploy. Keep the `tessdata/` folder (OCR language files).

## Tabs
- **Process** – fetch emails, upload files, manual entry, filters (client / status / direction / search), approve documents, exports.
- **Inbox log** – every email seen: sender, client, status (processed / skipped / error / partial), reason, documents created. Unknown senders can be added as clients in one click.
- **Clients** – client register with sender email addresses (auto-matching).
- **Coverage** – month calendar per client: days with and without income documents (weekly invoices cover their whole period), reminder text (SV + EN).
- **Agent** – ask questions in Swedish or English about clients, VAT, missing days, emails and document text.
- **Mailboxes** – add, test and switch the mailbox the app reads.

## Notes
- Only unread emails are read (max 4 per click). Mark an email unread to retry it.
- Exports: Documents, Line items (with suggested BAS accounts), Summary per client, Momsdeklaration draft (boxes 05, 10, 11, 12, 48, 49).
## What it reads
- **PDF** – text layer plus pictures inside the PDF (Uber puts the invoice table in a picture) via OCR.
- **Photos of receipts** – OCR (the `tessdata/` folder holds the Swedish and English language files, about 8 MB, keep it in the repo).
- **xlsx / csv / txt / email text** – read directly.
- Groq (any current text model, chosen automatically; see `/api/models`) turns the text into structured fields. If Groq is down, built-in rules still read Uber invoices and Swedish receipts.

## Fields saved per document
direction (income / expense), type, document number, date, period, client, form (AB / enskild firma), org nr, VAT numbers, issuer, platform, vendor, category, net, VAT rate, VAT, total, trips, hours, gross, tips, fees, line items.

## Exports
Email data, Uploads & manual, Tax report per client (Documents + Line items + Summary: income, output VAT, expenses, input VAT, VAT to pay, result), and CSV.

## Troubleshooting
- Table `bk_documents` is created automatically (the old `records` table is no longer used).
- Rows with no client show "(unassigned)": type the client in the table.

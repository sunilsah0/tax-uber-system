# Skattebox – bookkeeping inbox for accountants (Sweden)
Stack: Next.js (Vercel) · Neon Postgres · Groq (text AI) · built-in OCR (Tesseract, Swedish + English) · any IMAP mailbox

## Setup (about 20 minutes)
1. **Neon** – neon.tech → new project (choose an EU region) → copy the connection string → `DATABASE_URL`.
2. **Groq** – console.groq.com → API Keys → `GROQ_API_KEY`.
3. **Security** – choose `APP_PASSWORD` (login for the whole app) and `APP_SECRET` (long random text; encrypts mailbox passwords).
4. **Mailboxes** – add them inside the app (Mailboxes tab) with an app password. Optional: default mailbox via `IMAP_HOST`, `IMAP_USER`, `IMAP_PASS`.
5. `cp .env.example .env.local`, fill it in, `npm install`, `npm run dev` → http://localhost:3000
6. **Live**: push to GitHub → vercel.com → Import → add the same variables → Deploy. Keep the `tessdata/` folder (OCR language files).

## Convert to Excel (page /convert)
For accountants who only need the data in Excel: upload files, or fetch the mailbox, and every file (every email attachment separately) becomes its own .xlsx that looks like the document: one sheet per page with all text and tables in real columns exactly as printed, then a "Numbers (all pages)" sheet with clean numeric amounts and an "English (auto)" sheet. Nothing is calculated and no income/expense logic runs. Download one file, or all files of an email (or all uploads) as a ZIP.

Supported files: PDF (text and scanned/picture pages), photos and scans (JPG, PNG, TIFF, GIF, WEBP, BMP), Word .docx, Excel (xlsx, xls, ods), CSV, HTML and text. Not supported: old .doc/.ppt (save as .docx/.pdf) and iPhone HEIC photos (export as JPG).

## Full data capture
Every file is read completely: all pages, tables, text and images inside PDFs (OCR, Swedish + English), all sheets of xlsx/csv, and the email text. Rows keep their cells (columns), so tables such as the Foodora order list or the Cabonline trips come out as real columns. Per file you get an Excel with Summary, Line items, Key-values (label + English label + value) and Full data; "Full extracted data" in Export gives all files in one workbook. Column headers are bilingual (English / Svenska) and an automatic English column translates Swedish terms.
Known formats are read by exact rules (Food Today, Bolt, Uber summary and self-billed invoices, Foodora, Cabonline); other formats use Groq. If structuring fails, the full data is still saved.
Large emails: the app works for about 45 seconds per click and resumes where it stopped (click Fetch again). Already-read files are skipped (same content = same file).

## Pages
- **/** Inbox & documents (tabs below)
- **/dashboard** – BI-style dashboard: KPIs, income vs expenses per month, VAT per month, income and tax burden per client (click to filter), document and client status, pending tasks, upcoming deadlines, client table with status (ready / needs review / missing documents / no data).
- **/tax** – per client and year: tax estimate (enskild firma: egenavgifter, kommunal + statlig skatt, jobbskatteavdrag; AB: bolagsskatt), VAT per period with due dates, NE-bilaga pre-fill (R1, R2, R5, R6, R11, R13, R47), deadlines, AI helper, and a step-by-step self-filing guide.

## Tabs (page /)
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

## Tax estimate: assumptions (income year 2026)
Egenavgifter 28.97 %, 25 % schablonavdrag, skiktgräns 643,000, average kommunalskatt 32.38 % (editable per client), bolagsskatt 20.6 %, arbetsgivaravgift 31.42 %. Grundavdrag and jobbskatteavdrag are approximations; skattereduktioner, periodiseringsfond, expansionsfond and age rules are not included. Constants live in `lib/tax.js` - update them each year from Skatteverket's "Belopp och procent".

# Skattebox – live demo (all free tier)
Stack: Next.js (Vercel) · Neon Postgres · Groq (Llama, text only) + built-in OCR (Tesseract, Swedish/English) · Mailfence inbox via IMAP

## Setup (about 20 minutes)
1. **Neon** – neon.tech → new project → copy the connection string → `DATABASE_URL`. (Table is created automatically.)
2. **Groq** – console.groq.com → API Keys → create → `GROQ_API_KEY`.
3. **Demo inbox (Mailfence)** – use your Mailfence account. IMAP access works only on a paid plan or during the free trial; a plain free account is webmail only. In Mailfence open Settings → Account → Security → Services access and make sure IMAP is enabled. Put your address in `IMAP_USER` (if the login fails, try just the part before the @) and your password in `IMAP_PASS`. Keep `IMAP_HOST=imap.mailfence.com`.
4. **Run locally**: copy `.env.example` to `.env.local`, fill it in, then `npm install` and `npm run dev` → http://localhost:3000
5. **Go live**: push to GitHub → vercel.com (free, sign in with GitHub) → Import → add the same 5 variables (DATABASE_URL, GROQ_API_KEY, IMAP_HOST, IMAP_USER, IMAP_PASS) in Settings → Environment Variables → Deploy.

## Demo flow
Send an email from any address to the demo inbox with the Uber income statement and the expense invoice attached (PDF, image, xlsx or csv) → open the app → "Fetch & extract new emails" → check the table → download the Excel files.

## Notes
- Only unread emails are processed (max 5 per click); they are marked read afterwards.
- Scanned PDFs have no text; send them as images (Groq vision reads them).
- Always review numbers before filing. Add login before real client data (Neon Auth / Auth.js) and GDPR terms.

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

import { neon } from "@neondatabase/serverless";
export const q = (...a) => neon(process.env.DATABASE_URL)(...a);
let ready;
export function ensure() {
  return (ready ||= (async () => {
    await q`create table if not exists bk_documents(
      id serial primary key, created_at timestamptz default now(),
      direction text, doc_type text, doc_number text, doc_date text, period_start text, period_end text,
      client text, form text, orgnr text, client_vat_no text, issuer text, issuer_vat_no text, platform text, currency text,
      net_amount numeric, vat_amount numeric, total_amount numeric, vat_rate numeric,
      trips numeric, hours numeric, gross numeric, tips numeric, fees numeric,
      vendor text, category text, payment_method text, items jsonb default '[]'::jsonb, source text, kind text)`;
    for (const c of ["email_id int", "status text default 'needs_review'", "raw_text text", "counterparty text", "bas_account text", "due_date text"]) await q(`alter table bk_documents add column if not exists ${c}`);
    await q`create table if not exists bk_files(id serial primary key, created_at timestamptz default now(), hash text unique, name text, kind text, pages int, rows int, email_id int, source text, client text, content jsonb, text text, struct_source text, struct_error text)`;
    for (const c of ["file_id int", "payout_amount numeric", "notes text"]) await q(`alter table bk_documents add column if not exists ${c}`);
    await q`create table if not exists bk_clients(id serial primary key, name text unique not null, orgnr text, form text, emails text default '', platforms text default '', notes text default '')`;
    await q("alter table bk_clients add column if not exists vat_period text default 'quarterly'");
    await q`create table if not exists bk_tax_profiles(client text, year int, salary numeric, salary_tax numeric, other_income numeric, other_expenses numeric, prelim_paid numeric, kommun numeric, notes text, primary key(client, year))`;
    await q`create table if not exists bk_mailboxes(id serial primary key, label text, host text, username text, pass_enc text, active boolean default false, last_sync timestamptz)`;
    await q`create table if not exists bk_emails(id serial primary key, mailbox_id int, message_id text, from_name text, from_addr text, subject text, received_at timestamptz, n_attach int default 0, status text, reason text, client text, docs int default 0, created_at timestamptz default now(), unique(mailbox_id, message_id))`;
  })().catch((e) => { ready = null; throw e; }));
}

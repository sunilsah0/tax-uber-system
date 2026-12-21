import { neon } from "@neondatabase/serverless";
export const q = (...a) => neon(process.env.DATABASE_URL)(...a);
let ready;
export function ensure() {
  return (ready ||= q`create table if not exists bk_documents(
    id serial primary key, created_at timestamptz default now(),
    direction text, doc_type text, doc_number text, doc_date text, period_start text, period_end text,
    client text, form text, orgnr text, client_vat_no text, issuer text, issuer_vat_no text, platform text, currency text,
    net_amount numeric, vat_amount numeric, total_amount numeric, vat_rate numeric,
    trips numeric, hours numeric, gross numeric, tips numeric, fees numeric,
    vendor text, category text, payment_method text, items jsonb default '[]'::jsonb, source text, kind text)`.catch((e) => { ready = null; throw e; }));
}

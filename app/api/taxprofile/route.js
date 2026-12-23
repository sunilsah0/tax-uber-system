import { q, ensure } from "@/lib/db";
export const dynamic = "force-dynamic";
const err = (e) => Response.json({ error: e.message }, { status: 500 });
export async function GET() { try { await ensure(); return Response.json(await q`select * from bk_tax_profiles`); } catch (e) { return err(e); } }
export async function POST(req) {
  try {
    await ensure(); const b = await req.json(), n = (v) => (v === "" || v == null ? null : Number(v));
    if (!b.client || !b.year) throw new Error("Client and year are required");
    await q`insert into bk_tax_profiles(client,year,salary,salary_tax,other_income,other_expenses,prelim_paid,kommun,notes) values(${b.client},${+b.year},${n(b.salary)},${n(b.salary_tax)},${n(b.other_income)},${n(b.other_expenses)},${n(b.prelim_paid)},${n(b.kommun)},${b.notes || null})
      on conflict (client,year) do update set salary=excluded.salary, salary_tax=excluded.salary_tax, other_income=excluded.other_income, other_expenses=excluded.other_expenses, prelim_paid=excluded.prelim_paid, kommun=excluded.kommun, notes=excluded.notes`;
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}

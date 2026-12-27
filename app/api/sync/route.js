import { getBox, syncBox } from "@/lib/mail";
export const maxDuration = 60;
export async function POST(req) {
  try {
    const b = await req.json().catch(() => ({})), box = await getBox(b.mailbox_id);
    if (!box) return Response.json({ error: "No mailbox connected yet. Open the Mailboxes tab and add one." }, { status: 400 });
    return Response.json({ log: [`Reading ${box.label} (${box.user})`, ...(await syncBox(box, 4, b.mode === "convert"))] });
  } catch (e) { return Response.json({ error: "Mailbox: " + (e.responseText || e.message) }, { status: 500 }); }
}

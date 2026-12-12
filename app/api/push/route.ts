import { NextResponse, type NextRequest } from "next/server";
import { removeSub, saveSub, sendToAll, vapidKeys } from "@/lib/push";
import { weeklySummary } from "@/lib/summary";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ publicKey: (await vapidKeys()).publicKey });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (b.action === "test") {
      const s = await weeklySummary();
      return NextResponse.json(await sendToAll({ title: s.title, body: s.body, url: "/" }));
    }
    if (b.action === "unsubscribe") {
      await removeSub(String(b.endpoint ?? ""));
      return NextResponse.json({ ok: true });
    }
    const sub = b.subscription;
    if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint)) return fail("Assinatura inválida", 400);
    await saveSub(sub, String(b.who ?? "").slice(0, 60));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

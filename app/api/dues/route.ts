import { NextResponse, type NextRequest } from "next/server";
import { getReminderSettings, listDues, markPaid, setReminderSettings } from "@/lib/reminders";
import { fail } from "@/lib/http";
import { parseHours } from "@/components/reminderRules";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [dues, settings] = await Promise.all([listDues(), getReminderSettings()]);
    return NextResponse.json({ dues, settings });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (b.action === "settings") {
      const n = Math.round(Number(b.daysBefore));
      if (!(n >= 0 && n <= 15)) return fail("Escolha de 0 a 15 dias", 400);
      const list = (v: unknown) => (Array.isArray(v) ? v.join(",") : "");
      const hours = parseHours(`${list(b.hours?.base)}|${list(b.hours?.dueExtra)}`);
      if (!hours.base.length) return fail("Escolha pelo menos um horário", 400);
      await setReminderSettings({ daysBefore: n, to: b.to === "dono" ? "dono" : "todos", hours });
      return NextResponse.json({ ok: true });
    }
    const key = String(b.key ?? "");
    if (!/^(fixo|fatura):[\w-]+:\d{4}-\d{2}$/.test(key)) return fail("Vencimento inválido", 400);
    const due = (await listDues()).find((d) => d.key === key);
    await markPaid(key, b.paid !== false, {
      title: due?.title ?? String(b.title ?? "").slice(0, 100),
      amount: due?.amount ?? 0,
      dueDate: due?.dueDate ?? "",
    }, String(b.who ?? "").slice(0, 60));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { listFixed, runFixed, saveFixed } from "@/lib/fixed";
import { fail } from "@/lib/http";
import { parseDays, parseHours } from "@/components/reminderRules";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ fixed: await listFixed() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (b.action === "run") {
      const added = await runFixed();
      return NextResponse.json({ added });
    }
    const amount = Number(b.amount);
    const description = String(b.description ?? "").trim().slice(0, 200);
    if (!description) return fail("Descreva o gasto fixo", 400);
    if (!isFinite(amount) || amount <= 0) return fail("Valor inválido", 400);
    await saveFixed({
      row: Number.isInteger(b.row) && b.row >= 2 ? b.row : undefined,
      description,
      category: String(b.category ?? "Outros").slice(0, 60),
      amount: Math.round(amount * 100) / 100,
      day: Math.min(Math.max(Math.round(Number(b.day)) || 1, 1), 31),
      paidBy: String(b.paidBy ?? "").slice(0, 60),
      method: String(b.method ?? "").slice(0, 40),
      active: b.active !== false,
      card: String(b.card ?? "").slice(0, 60),
      remindDays: Array.isArray(b.remindDays) ? parseDays(b.remindDays.join(",")) : [],
      remindHours: hoursFromBody(b.remindHours),
      dueDay: Number.isInteger(Number(b.dueDay)) && Number(b.dueDay) >= 1 && Number(b.dueDay) <= 31 ? Number(b.dueDay) : 0,
      months: Number.isInteger(Number(b.months)) && Number(b.months) > 0 ? Math.min(Number(b.months), 600) : 0,
    });
    // Se o dia do gasto já chegou neste mês, lança agora (sem esperar o cron das 8h).
    // runFixed não duplica: confere o "Último mês lançado" e a origem fixo:<id>:<mês>.
    const added = await runFixed();
    return NextResponse.json({ ok: true, added });
  } catch (e) {
    return fail(e);
  }
}

function hoursFromBody(h: unknown) {
  const o = (h ?? {}) as { base?: unknown; dueExtra?: unknown };
  const list = (v: unknown) => (Array.isArray(v) ? v.join(",") : "");
  return parseHours(`${list(o.base)}|${list(o.dueExtra)}`);
}

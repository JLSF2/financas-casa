import { NextResponse, type NextRequest } from "next/server";
import { runFixed } from "@/lib/fixed";
import { sendToAll } from "@/lib/push";
import { weeklySummary } from "@/lib/summary";
import { isCron } from "@/lib/cron";
import { sendReminders } from "@/lib/reminders";
import { todayISO } from "@/lib/dates";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// Roda todo dia às 8h (Brasília) pelo Cron da Vercel (vercel.json):
// lança os gastos fixos, avisa dos vencimentos e, às segundas, manda o resumo semanal.
export async function GET(req: NextRequest) {
  if (!isCron(req)) return fail("Não autorizado", 401);
  const out: Record<string, unknown> = {};
  try {
    out.fixed = (await runFixed()).length;
  } catch (e) {
    out.fixedError = String(e);
  }
  try {
    out.reminders = await sendReminders();
  } catch (e) {
    out.remindersError = String(e);
  }
  const weekday = new Date(`${todayISO()}T12:00:00Z`).getUTCDay();
  if (weekday === 1 || req.nextUrl.searchParams.get("force") === "push") {
    try {
      const s = await weeklySummary();
      out.push = await sendToAll({ title: s.title, body: s.body, url: "/" });
    } catch (e) {
      out.pushError = String(e);
    }
  }
  return NextResponse.json(out);
}

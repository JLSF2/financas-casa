import { NextResponse, type NextRequest } from "next/server";
import { runFixed } from "@/lib/fixed";
import { sendToAll } from "@/lib/push";
import { weeklySummary } from "@/lib/summary";
import { isCron } from "@/lib/cron";
import { sendAnomalyAlerts, sendCardTurnovers, sendReminders } from "@/lib/reminders";
import { todayISO } from "@/lib/dates";
import { REMINDER_HOURS } from "@/components/reminderRules";
import { getConfig, setConfig } from "@/lib/store";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// Roda uma vez por dia em cada horário de lembrete (7h às 22h de Brasília), um cron para cada (vercel.json).
// O plano grátis da Vercel só permite crons diários; por isso são vários, cada um 1x por dia.
// Em cada horário: lança os gastos fixos (não duplica), manda os lembretes daquele horário e,
// às segundas às 8h, o resumo semanal.

/** Horário de Brasília deste disparo: pelo cabeçalho do cron (UTC), por ?h= ou pelo relógio. */
function slotHour(req: NextRequest): number {
  const sched = req.headers.get("x-vercel-cron-schedule");
  const m = sched?.trim().split(/\s+/);
  if (m && m.length >= 2 && /^\d+$/.test(m[1])) return (Number(m[1]) + 21) % 24; // UTC-3
  const h = Number(req.nextUrl.searchParams.get("h"));
  if (REMINDER_HOURS.includes(h)) return h;
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date())) % 24;
}
export async function GET(req: NextRequest) {
  if (!isCron(req)) return fail("Não autorizado", 401);
  const hour = slotHour(req);
  const today = todayISO();
  const out: Record<string, unknown> = { hour };
  try {
    // Fixos entram a partir das 8h; os horários seguintes só conferem (não duplica).
    if (hour >= 8) out.fixed = (await runFixed()).length;
  } catch (e) {
    out.fixedError = String(e);
  }
  try {
    // A Vercel às vezes dispara o mesmo cron duas vezes: anota o horário já enviado para não repetir.
    const slot = `${today}@${hour}`;
    if ((await getConfig())["lembrete_ultimo_envio"] === slot) out.reminders = "já enviado";
    else {
      await setConfig("lembrete_ultimo_envio", slot, "Último horário em que os lembretes foram enviados");
      out.reminders = await sendReminders(today, hour);
      if (hour === 8) out.turnovers = await sendCardTurnovers(today);
      if (hour === 8) out.anomalies = await sendAnomalyAlerts(today);
    }
  } catch (e) {
    out.remindersError = String(e);
  }
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  if ((weekday === 1 && hour === 8) || req.nextUrl.searchParams.get("force") === "push") {
    try {
      const s = await weeklySummary();
      out.push = await sendToAll({ title: s.title, body: s.body, url: "/" });
    } catch (e) {
      out.pushError = String(e);
    }
  }
  return NextResponse.json(out);
}

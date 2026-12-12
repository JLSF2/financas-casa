import { getBudget, listExpenses } from "./data";
import { daysInMonth, todayISO } from "./dates";
import { upcomingFixed } from "./fixed";

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

function addDays(iso: string, k: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + k);
  return d.toISOString().slice(0, 10);
}

/** Resumo dos últimos 7 dias e de como está o mês. */
export async function weeklySummary(today = todayISO()) {
  const month = today.slice(0, 7);
  const [all, budget] = await Promise.all([listExpenses(), getBudget(month)]);
  const weekStart = addDays(today, -6);
  const prevStart = addDays(today, -13);
  const prevEnd = addDays(today, -7);
  const sum = (from: string, to: string) =>
    all.filter((e) => e.date >= from && e.date <= to).reduce((s, e) => s + e.amount, 0);
  const week = sum(weekStart, today);
  const prevWeek = sum(prevStart, prevEnd);
  const monthSpent = all.filter((e) => e.date.startsWith(month) && e.date <= today).reduce((s, e) => s + e.amount, 0);
  const daysLeft = daysInMonth(month) - Number(today.slice(8, 10)) + 1;
  const origins = new Set(all.filter((e) => e.date.startsWith(month)).map((e) => e.origin).filter(Boolean) as string[]);
  const planned = (await upcomingFixed(month, origins, today).catch(() => [])).reduce((s, u) => s + u.amount, 0);
  const remaining = budget - monthSpent - planned;
  const perDay = budget > 0 && remaining > 0 ? remaining / daysLeft : null;
  const byCat = new Map<string, number>();
  for (const e of all) if (e.date >= weekStart && e.date <= today) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const top = [...byCat].sort((a, b) => b[1] - a[1])[0] ?? null;

  const lines = [`Últimos 7 dias: ${brl(week)}${prevWeek > 0 ? ` (${week >= prevWeek ? "+" : ""}${Math.round(((week - prevWeek) / prevWeek) * 100)}% vs semana anterior)` : ""}.`];
  if (budget > 0) {
    lines.push(remaining >= 0
      ? `Restam ${brl(remaining)} do orçamento do mês${planned > 0 ? ` (já descontando ${brl(planned)} de fixos a vencer)` : ""}${perDay ? `, ${brl(perDay)} por dia` : ""}.`
      : `O orçamento do mês passou ${brl(-remaining)}.`);
  } else {
    lines.push(`No mês: ${brl(monthSpent)}.`);
  }
  return {
    week, prevWeek, monthSpent, planned, budget, remaining, perDay, daysLeft,
    topCategory: top ? { name: top[0], value: top[1] } : null,
    title: "Resumo da semana",
    body: lines.join(" "),
  };
}

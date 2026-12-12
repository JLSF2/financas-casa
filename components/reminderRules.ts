// Dias de lembrete de um vencimento: quantos dias antes avisar (0 = no dia, -1 = dia seguinte, se não pago).
// Um aviso por dia, às 8h (cron diário da Vercel). Guardado na planilha como texto, ex.: "3,2,1,0".
// Vazio = usa o padrão da tela Vencimentos.

export const DAY_OPTIONS: { d: number; label: string }[] = [
  { d: 7, label: "7 dias antes" },
  { d: 5, label: "5 dias antes" },
  { d: 3, label: "3 dias antes" },
  { d: 2, label: "2 dias antes" },
  { d: 1, label: "1 dia antes" },
  { d: 0, label: "No dia" },
  { d: -1, label: "Dia seguinte" },
];

export const PRESETS: { label: string; days: number[] }[] = [
  { label: "Últimos 3 dias e no dia", days: [3, 2, 1, 0, -1] },
  { label: "Última semana", days: [7, 5, 3, 2, 1, 0, -1] },
];

export function defaultDays(daysBefore: number) {
  return [...new Set([daysBefore, 0, -1])].sort((a, b) => b - a);
}

export function parseDays(s: unknown): number[] {
  return [...new Set(String(s ?? "").split(/[,;\s]+/).filter((x) => x !== "").map(Number)
    .filter((n) => Number.isInteger(n) && n >= -1 && n <= 15))].sort((a, b) => b - a);
}

export const formatDays = (days: number[]) => [...new Set(days)].sort((a, b) => b - a).join(",");

export function describeDays(days: number[]) {
  const before = days.filter((d) => d > 0);
  const parts: string[] = [];
  if (before.length) parts.push(`${before.join(", ")} ${before.length === 1 && before[0] === 1 ? "dia" : "dias"} antes`);
  if (days.includes(0)) parts.push("no dia");
  if (days.includes(-1)) parts.push("no dia seguinte");
  return parts.join(", ").replace(/, ([^,]*)$/, " e $1");
}

// ---------- Horários ----------
// O plano grátis (Hobby) da Vercel só permite crons que rodam 1 vez por dia, mas aceita até 100 deles.
// Por isso há um cron diário para cada horário abaixo (vercel.json), e cada um pode atrasar até ~59 min.
// Se mudar esta lista, gere o vercel.json de novo (scripts/gen-crons.mjs).
export const REMINDER_HOURS = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

/** base = horários em todos os dias escolhidos; dueExtra = horários a mais só no dia do vencimento. */
export type ReminderHours = { base: number[]; dueExtra: number[] };
export const DEFAULT_HOURS: ReminderHours = { base: [8], dueExtra: [] };

const hourList = (s: string) => [...new Set(s.split(/[,;\s]+/).filter(Boolean).map(Number).filter((h) => REMINDER_HOURS.includes(h)))].sort((a, b) => a - b);

/** "8,19|12" -> { base: [8, 19], dueExtra: [12] }. Vazio -> base vazia (usa o padrão). */
export function parseHours(s: unknown): ReminderHours {
  const [a = "", b = ""] = String(s ?? "").split("|");
  return { base: hourList(a), dueExtra: hourList(b) };
}

export function formatHours(h: ReminderHours) {
  if (!h.base.length && !h.dueExtra.length) return "";
  const base = [...new Set(h.base)].sort((a, b) => a - b).join(",");
  const extra = [...new Set(h.dueExtra.filter((x) => !h.base.includes(x)))].sort((a, b) => a - b).join(",");
  return extra ? `${base}|${extra}` : base;
}

/** Horários de um dia: base (ou o padrão) + extras no dia do vencimento. */
export function hoursOn(h: ReminderHours, fallback: ReminderHours, daysLeft: number) {
  const use = h.base.length ? h : fallback;
  return [...new Set([...use.base, ...(daysLeft === 0 ? use.dueExtra : [])])];
}

export function describeHours(h: ReminderHours) {
  const f = (l: number[]) => l.map((x) => `${x}h`).join(", ").replace(/, ([^,]*)$/, " e $1");
  if (!h.base.length) return "";
  return `às ${f(h.base)}${h.dueExtra.length ? ` (+ ${f(h.dueExtra)} no dia)` : ""}`;
}

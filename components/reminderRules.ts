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

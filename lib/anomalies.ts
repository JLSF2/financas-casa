// Alerta de gasto fora do padrão: compara o gasto de cada categoria no mês com a média dos meses anteriores.
import type { Expense } from "./data";

export type Anomaly = { category: string; spent: number; avg: number; pct: number; months: number };

// Regras (ajuste aqui):
export const ANOMALY_RULES = {
  months: 3, // compara com a média dos últimos 3 meses (ou menos, se o app tiver menos histórico)
  minPct: 0.3, // pelo menos 30% acima da média
  minDiff: 50, // e pelo menos R$ 50 acima (evita alertas em categorias pequenas)
  minSpent: 100, // e o mês já tem pelo menos R$ 100 na categoria
};

function shift(month: string, k: number) {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + k, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Categorias do mês que já passaram do normal. No mês atual conta só o que foi gasto até hoje
 * (sem projeção), então o alerta só aparece quando o gasto real já passou da média.
 * Meses antes do primeiro lançamento do app não entram na média. Categoria sem histórico não gera alerta.
 */
export function findAnomalies(all: Expense[], month: string, today: string): Anomaly[] {
  if (!all.length) return [];
  const first = all.reduce((m, e) => (e.date < m ? e.date : m), all[0].date).slice(0, 7);
  const prev: string[] = [];
  for (let k = 1; k <= ANOMALY_RULES.months; k++) {
    const m = shift(month, -k);
    if (m >= first) prev.push(m);
  }
  if (!prev.length) return [];
  const limit = month === today.slice(0, 7) ? today : `${month}-31`;
  const cur = new Map<string, number>();
  const past = new Map<string, number>();
  for (const e of all) {
    const m = e.date.slice(0, 7);
    if (m === month && e.date <= limit) cur.set(e.category, (cur.get(e.category) ?? 0) + e.amount);
    else if (prev.includes(m)) past.set(e.category, (past.get(e.category) ?? 0) + e.amount);
  }
  const out: Anomaly[] = [];
  for (const [category, spent] of cur) {
    const avg = (past.get(category) ?? 0) / prev.length;
    if (avg <= 0) continue;
    const pct = spent / avg - 1;
    if (pct >= ANOMALY_RULES.minPct && spent - avg >= ANOMALY_RULES.minDiff && spent >= ANOMALY_RULES.minSpent) {
      out.push({ category, spent: round(spent), avg: round(avg), pct, months: prev.length });
    }
  }
  return out.sort((a, b) => b.pct - a.pct);
}

const round = (n: number) => Math.round(n * 100) / 100;

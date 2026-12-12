// Previsão do fim do mês: quanto sobra (ou falta) do orçamento se o ritmo atual continuar.
import type { Expense } from "./data";

export type Forecast = {
  projected: number; // gasto total previsto no fim do mês
  leftover: number; // orçamento - previsto (negativo = falta)
  dailyRate: number; // ritmo usado para os gastos do dia a dia (R$/dia)
  basis: "ritmo" | "misto" | "historico";
};

const isCommitted = (e: Expense) => !!e.origin && /^(fixo|parc):/.test(e.origin);

function shift(month: string, k: number) {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + k, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
const dim = (m: string) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();

/**
 * Separa o que já é compromisso (fixos, parcelas, lançamentos com data futura e fixos a vencer)
 * dos gastos do dia a dia. Só os do dia a dia são projetados pelo ritmo (R$/dia até hoje).
 * Nos primeiros dias o ritmo ainda é instável, então mistura com a média diária dos meses anteriores
 * (peso do ritmo atual cresce até o dia 10). Sem histórico, a previsão só aparece a partir do dia 5.
 */
export function forecastMonth(all: Expense[], month: string, today: string, budget: number, planned: number): Forecast | null {
  if (budget <= 0 || today.slice(0, 7) !== month) return null;
  const day = Number(today.slice(8, 10));
  const days = dim(month);
  let committed = planned;
  let variable = 0;
  for (const e of all) {
    if (!e.date.startsWith(month)) continue;
    if (isCommitted(e) || e.date > today) committed += e.amount;
    else variable += e.amount;
  }
  // média diária do dia a dia nos meses anteriores (até 3, desde o primeiro lançamento do app)
  const first = all.length ? all.reduce((m, e) => (e.date < m ? e.date : m), all[0].date).slice(0, 7) : month;
  let histTotal = 0;
  let histDays = 0;
  for (let k = 1; k <= 3; k++) {
    const m = shift(month, -k);
    if (m < first) break;
    histDays += dim(m);
    for (const e of all) if (e.date.startsWith(m) && !isCommitted(e)) histTotal += e.amount;
  }
  const histRate = histDays ? histTotal / histDays : null;
  const paceRate = variable / day;
  let dailyRate: number;
  let basis: Forecast["basis"];
  if (histRate === null) {
    if (day < 5) return null;
    dailyRate = paceRate;
    basis = "ritmo";
  } else {
    const w = Math.min(1, day / 10);
    dailyRate = w * paceRate + (1 - w) * histRate;
    basis = w === 1 ? "ritmo" : day <= 2 ? "historico" : "misto";
  }
  const projected = variable + committed + dailyRate * (days - day);
  const r = (n: number) => Math.round(n * 100) / 100;
  return { projected: r(projected), leftover: r(budget - projected), dailyRate: r(dailyRate), basis };
}

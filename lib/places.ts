// Ranking de onde a casa mais gasta, agrupando pela descrição do lançamento
// ("Mercado", "mercado ", "Mercado (2/3)" viram o mesmo lugar).
import type { Expense } from "./data";

export type Place = { name: string; total: number; count: number; category: string };

export const placeKey = (s: string) =>
  s.replace(/\s*\(\d+\/\d+\)\s*$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Gastos fixos (aluguel, internet...) ficam de fora: o ranking é dos lugares do dia a dia. */
export function rankPlaces(expenses: Expense[]): Place[] {
  const map = new Map<string, { names: Map<string, number>; cats: Map<string, number>; total: number; count: number }>();
  for (const e of expenses) {
    if (e.origin?.startsWith("fixo:")) continue;
    const key = placeKey(e.description);
    if (!key) continue;
    const g = map.get(key) ?? { names: new Map(), cats: new Map(), total: 0, count: 0 };
    const label = e.description.replace(/\s*\(\d+\/\d+\)\s*$/, "").trim();
    g.names.set(label, (g.names.get(label) ?? 0) + 1);
    g.cats.set(e.category, (g.cats.get(e.category) ?? 0) + e.amount);
    g.total += e.amount;
    g.count++;
    map.set(key, g);
  }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])[0][0];
  return [...map.values()]
    .map((g) => ({ name: top(g.names), total: Math.round(g.total * 100) / 100, count: g.count, category: top(g.cats) }))
    .sort((a, b) => b.total - a.total);
}

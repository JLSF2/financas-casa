import type { NewExpense } from "./data";

export function addMonths(iso: string, k: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1 + k, 1));
  const last = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(d, last));
  return base.toISOString().slice(0, 10);
}

/** Divide uma compra em n parcelas mensais; os centavos que sobram vão na primeira. */
export function splitInstallments(e: NewExpense, n: number): NewExpense[] {
  const total = Math.round(e.amount * 100);
  const each = Math.floor(total / n);
  const group = Math.random().toString(36).slice(2, 8);
  return Array.from({ length: n }, (_, i) => ({
    ...e,
    date: addMonths(e.date, i),
    description: `${e.description} (${i + 1}/${n})`,
    amount: (i === 0 ? total - each * (n - 1) : each) / 100,
    origin: `parc:${group}:${i + 1}/${n}`,
  }));
}


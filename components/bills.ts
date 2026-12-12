// Agrupa gastos no cartão pela fatura. Compra até o dia do fechamento entra na fatura
// que fecha naquele mês; depois disso, na do mês seguinte.
import { shiftMonth } from "./format";

export type CardExpense = { row: number; date: string; description: string; category: string; amount: number; paidBy: string; card?: string };
export type Bill = {
  closeMonth: string; // AAAA-MM em que a fatura fecha
  closeDate: string;
  dueDate: string | null;
  total: number;
  items: CardExpense[];
};

function clampDate(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function billMonth(date: string, closingDay: number) {
  const month = date.slice(0, 7);
  return date <= clampDate(month, closingDay) ? month : shiftMonth(month, 1);
}

export function groupBills(expenses: CardExpense[], closingDay: number, dueDay: number | null): Bill[] {
  const map = new Map<string, Bill>();
  for (const e of expenses) {
    const cm = billMonth(e.date, closingDay);
    let b = map.get(cm);
    if (!b) {
      const dueMonth = dueDay && dueDay <= closingDay ? shiftMonth(cm, 1) : cm;
      b = { closeMonth: cm, closeDate: clampDate(cm, closingDay), dueDate: dueDay ? clampDate(dueMonth, dueDay) : null, total: 0, items: [] };
      map.set(cm, b);
    }
    b.total += e.amount;
    b.items.push(e);
  }
  for (const b of map.values()) b.items.sort((a, c) => (a.date < c.date ? 1 : -1));
  return [...map.values()].sort((a, b) => (a.closeMonth < b.closeMonth ? -1 : 1));
}

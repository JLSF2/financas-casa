import { NextResponse, type NextRequest } from "next/server";
import { listBudgets, listExpenses } from "@/lib/data";
import { currentMonth, isMonth } from "@/lib/dates";
import { fail } from "@/lib/http";
import { rankPlaces } from "@/lib/places";

export const dynamic = "force-dynamic";

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  while ((y < ty || (y === ty && m <= tm)) && out.length < 60) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const toP = sp.get("to");
    const fromP = sp.get("from");
    const to = isMonth(toP) ? toP : currentMonth();
    let from = isMonth(fromP) ? fromP : to;
    if (from > to) from = to;
    const months = monthsBetween(from, to);
    const [expenses, budgets] = await Promise.all([listExpenses(), listBudgets()]);
    const idx = new Map(months.map((m, i) => [m, i]));
    const rows = months.map((month) => ({
      month,
      total: 0,
      count: 0,
      budget: budgets.find((b) => b.month === month)?.amount ?? 0,
      byCategory: {} as Record<string, number>,
    }));
    for (const e of expenses) {
      const i = idx.get(e.date.slice(0, 7));
      if (i === undefined) continue;
      const r = rows[i];
      r.total += e.amount;
      r.count++;
      r.byCategory[e.category] = (r.byCategory[e.category] ?? 0) + e.amount;
    }
    const places = rankPlaces(expenses.filter((e) => idx.has(e.date.slice(0, 7)))).slice(0, 30);
    return NextResponse.json({ from, to, months: rows, places });
  } catch (e) {
    return fail(e);
  }
}

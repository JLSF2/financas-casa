import { NextResponse, type NextRequest } from "next/server";
import { listExpenses } from "@/lib/data";
import { upcomingFixed } from "@/lib/fixed";
import { currentMonth, isMonth } from "@/lib/dates";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

/** O que já está comprometido num mês: fixos (lançados ou a vencer), parcelas e lançamentos com data marcada. */
export async function GET(req: NextRequest) {
  try {
    const m = req.nextUrl.searchParams.get("month");
    const month = isMonth(m) ? m : currentMonth();
    const expenses = (await listExpenses()).filter((e) => e.date.startsWith(month));
    const origins = new Set(expenses.map((e) => e.origin).filter(Boolean) as string[]);
    const upcoming = await upcomingFixed(month, origins).catch(() => []);
    let fixed = upcoming.reduce((s, u) => s + u.amount, 0);
    let installments = 0;
    let other = 0;
    for (const e of expenses) {
      if (e.origin?.startsWith("fixo:")) fixed += e.amount;
      else if (e.origin?.startsWith("parc:")) installments += e.amount;
      else other += e.amount;
    }
    const r = (n: number) => Math.round(n * 100) / 100;
    return NextResponse.json({ month, fixed: r(fixed), installments: r(installments), other: r(other), total: r(fixed + installments + other) });
  } catch (e) {
    return fail(e);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { listBudgets, setBudget } from "@/lib/data";
import { isMonth } from "@/lib/dates";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ budgets: await listBudgets() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const amount = Number(b.amount);
    if (!isMonth(b.month)) return fail("Mês inválido", 400);
    if (!isFinite(amount) || amount < 0) return fail("Valor inválido", 400);
    await setBudget(b.month, Math.round(amount * 100) / 100);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

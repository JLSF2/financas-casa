import { NextResponse, type NextRequest } from "next/server";
import { addExpense, deleteExpense, getBudget, listExpenses } from "@/lib/data";
import { currentMonth, isISODate, isMonth } from "@/lib/dates";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const m = req.nextUrl.searchParams.get("month");
    const month = isMonth(m) ? m : currentMonth();
    const [expenses, budget] = await Promise.all([listExpenses(month), getBudget(month)]);
    return NextResponse.json({ month, budget, expenses });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const amount = Number(b.amount);
    if (!isISODate(b.date)) return fail("Data inválida", 400);
    if (!isFinite(amount) || amount <= 0) return fail("Valor inválido", 400);
    const description = String(b.description ?? "").trim().slice(0, 200);
    if (!description) return fail("Descreva o gasto", 400);
    await addExpense({
      date: b.date,
      description,
      category: String(b.category ?? "Outros").slice(0, 60),
      amount: Math.round(amount * 100) / 100,
      paidBy: String(b.paidBy ?? "").slice(0, 60),
      method: String(b.method ?? "").slice(0, 40),
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const b = await req.json();
    const row = Number(b.row);
    if (!Number.isInteger(row) || row < 2) return fail("Linha inválida", 400);
    await deleteExpense(row, { date: String(b.date), amount: Number(b.amount) });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e, 409);
  }
}

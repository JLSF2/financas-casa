import { NextResponse, type NextRequest } from "next/server";
import { addExpense, addExpenses, deleteExpense, getBudget, getExpense, listExpenses, updateExpense, type NewExpense } from "@/lib/data";
import { currentMonth, isISODate, isMonth } from "@/lib/dates";
import { fail } from "@/lib/http";
import { splitInstallments } from "@/lib/installments";
import { limitAlerts, listLimits } from "@/lib/limits";
import { upcomingFixed } from "@/lib/fixed";
import { findAnomalies } from "@/lib/anomalies";
import { forecastMonth } from "@/lib/forecast";
import { todayISO } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const rowP = req.nextUrl.searchParams.get("row");
    if (rowP) {
      const e = await getExpense(Number(rowP));
      return e ? NextResponse.json({ expense: e }) : fail("Lançamento não encontrado", 404);
    }
    const m = req.nextUrl.searchParams.get("month");
    const month = isMonth(m) ? m : currentMonth();
    const [all, budget, limits] = await Promise.all([
      listExpenses(),
      getBudget(month),
      listLimits().catch(() => ({})),
    ]);
    const expenses = all.filter((e) => e.date.startsWith(month));
    const anomalies = findAnomalies(all, month, todayISO());
    const origins = new Set(expenses.map((e) => e.origin).filter(Boolean) as string[]);
    const upcoming = await upcomingFixed(month, origins).catch(() => []);
    const forecast = forecastMonth(all, month, todayISO(), budget, upcoming.reduce((s, u) => s + u.amount, 0));
    return NextResponse.json({ month, budget, expenses, limits, upcoming, anomalies, forecast });
  } catch (e) {
    return fail(e);
  }
}

function parseBody(b: Record<string, unknown>): NewExpense | string {
  const amount = Number(b.amount);
  if (!isISODate(b.date)) return "Data inválida";
  if (!isFinite(amount) || amount <= 0) return "Valor inválido";
  const description = String(b.description ?? "").trim().slice(0, 200);
  if (!description) return "Descreva o gasto";
  return {
    date: b.date,
    description,
    category: String(b.category ?? "Outros").slice(0, 60),
    amount: Math.round(amount * 100) / 100,
    paidBy: String(b.paidBy ?? "").slice(0, 60),
    method: String(b.method ?? "").slice(0, 40),
    card: b.card === undefined ? undefined : String(b.card).slice(0, 60),
    receipt: typeof b.receipt === "string" && /^(private|public):https:\/\//.test(b.receipt) ? b.receipt
      : b.receipt === "" ? "" : undefined,
  };
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const e = parseBody(b);
    if (typeof e === "string") return fail(e, 400);
    const n = Math.round(Number(b.installments) || 1);
    if (n > 1 && n <= 48) {
      await addExpenses(splitInstallments(e, n));
      return NextResponse.json(
        { ok: true, installments: n, alert: await alertFor(e.category, e.date.slice(0, 7)) },
        { status: 201 },
      );
    }
    await addExpense(e);
    return NextResponse.json({ ok: true, alert: await alertFor(e.category, e.date.slice(0, 7)) }, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}

/** Depois de salvar, avisa se a categoria passou de 80% do limite no mês. */
async function alertFor(category: string, month: string) {
  try {
    const limits = await listLimits();
    if (!limits[category]) return null;
    const spent = (await listExpenses(month))
      .filter((x) => x.category === category)
      .reduce((s, x) => s + x.amount, 0);
    return limitAlerts({ [category]: spent }, { [category]: limits[category] })[0] ?? null;
  } catch {
    return null;
  }
}

export async function PUT(req: NextRequest) {
  try {
    const b = await req.json();
    const row = Number(b.row);
    if (!Number.isInteger(row) || row < 2) return fail("Linha inválida", 400);
    const e = parseBody(b);
    if (typeof e === "string") return fail(e, 400);
    const orig = b.original ?? {};
    await updateExpense(row, { date: String(orig.date), amount: Number(orig.amount) }, e);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e, 409);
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

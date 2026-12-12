import { NextResponse } from "next/server";
import { listExpenses } from "@/lib/data";
import { listCards } from "@/lib/cards";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
const isCard = (m: string) => /^(cart[aã]o|cr[eé]dito)$/i.test(m.trim());

export async function GET() {
  try {
    const [cards, all] = await Promise.all([listCards(), listExpenses()]);
    return NextResponse.json({ cards, expenses: all.filter((e) => isCard(e.method)) });
  } catch (e) {
    return fail(e);
  }
}

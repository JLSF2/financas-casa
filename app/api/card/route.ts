import { NextResponse, type NextRequest } from "next/server";
import { listExpenses } from "@/lib/data";
import { getConfig, setConfig } from "@/lib/store";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
const isCard = (m: string) => /^(cart[aã]o|cr[eé]dito)$/i.test(m.trim());

export async function GET() {
  try {
    const [cfg, all] = await Promise.all([getConfig(), listExpenses()]);
    return NextResponse.json({
      closingDay: Number(cfg["cartao_dia_fechamento"]) || null,
      dueDay: Number(cfg["cartao_dia_vencimento"]) || null,
      expenses: all.filter((e) => isCard(e.method)),
    });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const closing = Math.round(Number(b.closingDay));
    const due = Math.round(Number(b.dueDay));
    if (!(closing >= 1 && closing <= 31)) return fail("Dia de fechamento inválido", 400);
    if (!(due >= 1 && due <= 31)) return fail("Dia de vencimento inválido", 400);
    await setConfig("cartao_dia_fechamento", String(closing), "Dia em que a fatura do cartão fecha");
    await setConfig("cartao_dia_vencimento", String(due), "Dia de vencimento da fatura do cartão");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

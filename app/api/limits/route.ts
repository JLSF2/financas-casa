import { NextResponse, type NextRequest } from "next/server";
import { listLimits, removeLimit, setLimit } from "@/lib/limits";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ limits: await listLimits() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const category = String(b.category ?? "").trim().slice(0, 60);
    const amount = Number(b.amount);
    if (!category) return fail("Categoria inválida", 400);
    if (!isFinite(amount) || amount < 0) return fail("Valor inválido", 400);
    await setLimit(category, Math.round(amount * 100) / 100);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const b = await req.json();
    const category = String(b.category ?? "").trim();
    if (!category) return fail("Categoria inválida", 400);
    await removeLimit(category);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

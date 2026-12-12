import { NextResponse, type NextRequest } from "next/server";
import { listCards, removeCard, saveCard } from "@/lib/cards";
import { fail } from "@/lib/http";
import { parseDays, parseHours } from "@/components/reminderRules";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ cards: await listCards() });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    await saveCard({
      row: Number.isInteger(b.row) && b.row >= 2 ? b.row : undefined,
      name: String(b.name ?? ""),
      owner: String(b.owner ?? "").slice(0, 60),
      closingDay: Number(b.closingDay),
      dueDay: Number(b.dueDay),
      remindDays: Array.isArray(b.remindDays) ? parseDays(b.remindDays.join(",")) : [],
      remindHours: hoursFromBody(b.remindHours),
      notifyTurn: b.notifyTurn !== false,
    });
    return NextResponse.json({ ok: true, cards: await listCards() });
  } catch (e) {
    return fail(e, 400);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const b = await req.json();
    const row = Number(b.row);
    if (!Number.isInteger(row) || row < 2) return fail("Cartão inválido", 400);
    await removeCard(row);
    return NextResponse.json({ ok: true, cards: await listCards() });
  } catch (e) {
    return fail(e, 400);
  }
}

function hoursFromBody(h: unknown) {
  const o = (h ?? {}) as { base?: unknown; dueExtra?: unknown };
  const list = (v: unknown) => (Array.isArray(v) ? v.join(",") : "");
  return parseHours(`${list(o.base)}|${list(o.dueExtra)}`);
}

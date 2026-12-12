import { NextResponse, type NextRequest } from "next/server";
import { runFixed } from "@/lib/fixed";
import { isCron } from "@/lib/cron";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// Roda todo dia às 8h (horário de Brasília) pelo Cron da Vercel (vercel.json).
export async function GET(req: NextRequest) {
  if (!isCron(req)) return fail("Não autorizado", 401);
  try {
    const added = await runFixed();
    return NextResponse.json({ fixed: added.length });
  } catch (e) {
    return fail(e);
  }
}

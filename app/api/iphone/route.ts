import { NextResponse, type NextRequest } from "next/server";
import { newToken, tokenOf } from "@/lib/shortcut";
import { people } from "@/lib/data";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// Protegida pelo PIN do app: mostra/gera o código pessoal usado nos atalhos.
export async function GET(req: NextRequest) {
  try {
    const who = req.nextUrl.searchParams.get("who") ?? "";
    if (!people().includes(who)) return fail("Pessoa inválida", 400);
    return NextResponse.json({ who, token: (await tokenOf(who)) ?? (await newToken(who)) });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const who = String(b.who ?? "");
    if (!people().includes(who)) return fail("Pessoa inválida", 400);
    return NextResponse.json({ who, token: await newToken(who) });
  } catch (e) {
    return fail(e);
  }
}

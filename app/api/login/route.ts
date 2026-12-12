import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, expectedToken, tokenFor } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { pin } = await req.json().catch(() => ({ pin: "" }));
  const expected = await expectedToken();
  if (!expected || (await tokenFor(String(pin))) !== expected) {
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "PIN incorreto" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, expected, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

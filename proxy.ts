import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, expectedToken } from "@/lib/auth";

export async function proxy(req: NextRequest) {
  const expected = await expectedToken();
  if (!expected) return NextResponse.next(); // sem APP_PIN configurado, app fica aberto
  if (req.cookies.get(COOKIE)?.value === expected) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!login|api/login|api/cron|api/atalho|_next/static|_next/image|icons/|manifest.webmanifest|sw.js|favicon.ico).*)",
  ],
};

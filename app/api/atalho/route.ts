import { NextResponse, type NextRequest } from "next/server";
import { addFromShortcut, monthStatus, personByToken } from "@/lib/shortcut";

export const dynamic = "force-dynamic";

// Rota pública para os atalhos do iPhone (Siri e widget). Fica fora do login por PIN,
// mas exige o código pessoal (?token=... ou cabeçalho Authorization: Bearer ...).
function tokenFrom(req: NextRequest, body?: Record<string, unknown>) {
  const h = req.headers.get("authorization");
  if (h?.startsWith("Bearer ")) return h.slice(7).trim();
  return req.nextUrl.searchParams.get("token") ?? (typeof body?.token === "string" ? body.token : null);
}

const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Widget: quanto ainda dá para gastar no mês. */
export async function GET(req: NextRequest) {
  try {
    const who = await personByToken(tokenFrom(req));
    if (!who) return json({ ok: false, mensagem: "Código inválido. Gere um novo no app, em Mais > iPhone." }, 401);
    return json({ ok: true, ...(await monthStatus()) });
  } catch (e) {
    console.error(e);
    return json({ ok: false, mensagem: "Não consegui ler a planilha agora." }, 500);
  }
}

/** Siri: { "texto": "50 reais no mercado" }. Responde { mensagem } para a Siri falar. */
export async function POST(req: NextRequest) {
  try {
    let body: Record<string, unknown> = {};
    const raw = await req.text();
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = { texto: raw }; }
    const who = await personByToken(tokenFrom(req, body));
    if (!who) return json({ ok: false, mensagem: "Código inválido. Gere um novo no app, em Mais > iPhone." }, 401);
    const text = String(body.texto ?? body.text ?? body.Texto ?? "").trim().slice(0, 300);
    if (!text) return json({ ok: false, mensagem: "Não ouvi nada. Diga, por exemplo: 50 reais no mercado." }, 400);
    const r = await addFromShortcut(text, who);
    return json({ ...r, mensagem: r.message }, r.ok ? 201 : 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, mensagem: "Não consegui salvar agora. Tente de novo pelo app." }, 500);
  }
}

import { NextResponse, type NextRequest } from "next/server";
import { get, put } from "@vercel/blob";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
const MAX = 4 * 1024 * 1024;

// Envia a foto do comprovante para o Vercel Blob. Tenta guardar como privada;
// se a loja só aceitar arquivos públicos, guarda como pública (com nome aleatório).
export async function POST(req: NextRequest) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return fail("Comprovantes ainda não configurados: crie um Blob store na Vercel (veja o README).", 501);
    }
    const type = req.headers.get("content-type") ?? "image/jpeg";
    if (!/^image\//.test(type)) return fail("Envie uma imagem", 400);
    const body = await req.arrayBuffer();
    if (body.byteLength > MAX) return fail("Imagem muito grande", 413);
    const name = `comprovantes/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`;
    try {
      const r = await put(name, Buffer.from(body), { access: "private", contentType: type });
      return NextResponse.json({ ref: `private:${r.url}` });
    } catch (e) {
      if (!/access|private|public/i.test(String(e))) throw e;
      const r = await put(name, Buffer.from(body), { access: "public", contentType: type, addRandomSuffix: true });
      return NextResponse.json({ ref: `public:${r.url}` });
    }
  } catch (e) {
    return fail(e);
  }
}

// Mostra o comprovante (só para quem está logado no app).
export async function GET(req: NextRequest) {
  try {
    const ref = req.nextUrl.searchParams.get("ref") ?? "";
    const [access, ...rest] = ref.split(":");
    const url = rest.join(":");
    if (!/^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\//i.test(url)) return fail("Comprovante inválido", 400);
    if (access === "public") return NextResponse.redirect(url);
    const r = await get(url, { access: "private" });
    if (!r) return fail("Comprovante não encontrado", 404);
    return new NextResponse(r.stream, {
      headers: { "Content-Type": r.blob.contentType ?? "image/jpeg", "Cache-Control": "private, max-age=86400" },
    });
  } catch (e) {
    return fail(e);
  }
}

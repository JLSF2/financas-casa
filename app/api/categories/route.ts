import { NextResponse, type NextRequest } from "next/server";
import { listCategories } from "@/lib/data";
import { addCategory, categoryUsage, removeCategory, renameCategory } from "@/lib/categories";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [categories, usage] = await Promise.all([listCategories(), categoryUsage()]);
    return NextResponse.json({ categories, usage });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const name = await addCategory(b.name);
    return NextResponse.json({ ok: true, name, categories: await listCategories() });
  } catch (e) {
    return fail(e, 400);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const b = await req.json();
    const changed = await renameCategory(b.from, b.to);
    return NextResponse.json({ ok: true, changed, categories: await listCategories() });
  } catch (e) {
    return fail(e, 400);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const b = await req.json();
    await removeCategory(b.name);
    return NextResponse.json({ ok: true, categories: await listCategories() });
  } catch (e) {
    return fail(e, 400);
  }
}

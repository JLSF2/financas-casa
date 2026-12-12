import { NextResponse } from "next/server";
import { listCategories, PAYMENT_METHODS, people } from "@/lib/data";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({
      categories: await listCategories(),
      people: people(),
      methods: PAYMENT_METHODS,
      sheetUrl: process.env.SPREADSHEET_ID
        ? `https://docs.google.com/spreadsheets/d/${process.env.SPREADSHEET_ID}/edit`
        : null,
    });
  } catch (e) {
    return fail(e);
  }
}

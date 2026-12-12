import { NextResponse } from "next/server";
import { weeklySummary } from "@/lib/summary";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await weeklySummary());
  } catch (e) {
    return fail(e);
  }
}

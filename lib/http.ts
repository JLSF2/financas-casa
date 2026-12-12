import { NextResponse } from "next/server";

export function fail(e: unknown, status = 500) {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(msg);
  return NextResponse.json({ error: msg }, { status });
}

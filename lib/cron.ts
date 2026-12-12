import type { NextRequest } from "next/server";

/** Aceita a chamada do Cron da Vercel (com CRON_SECRET, se configurado). */
export function isCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers.get("authorization") === `Bearer ${secret}`;
  return (req.headers.get("user-agent") ?? "").startsWith("vercel-cron");
}

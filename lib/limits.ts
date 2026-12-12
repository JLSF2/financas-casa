import { batchUpdate, getValues, sheetIdByTitle, updateValues } from "./sheets";
import { ensureSheet, num, q } from "./store";

export const SHEET_LIMITS = "Limites";
const HEAD = ["Categoria", "Limite mensal (R$)"];

export async function listLimits(): Promise<Record<string, number>> {
  await ensureSheet(SHEET_LIMITS, HEAD);
  const rows = await getValues(`${q(SHEET_LIMITS)}!A2:B`);
  const out: Record<string, number> = {};
  for (const r of rows) {
    const c = String(r[0] ?? "").trim();
    const v = num(r[1]);
    if (c && v > 0) out[c] = v;
  }
  return out;
}

export async function setLimit(category: string, amount: number) {
  await ensureSheet(SHEET_LIMITS, HEAD);
  const rows = await getValues(`${q(SHEET_LIMITS)}!A:A`);
  const i = rows.findIndex((r) => String(r[0] ?? "").trim() === category);
  const row = i >= 0 ? i + 1 : rows.length + 1;
  await updateValues(`${q(SHEET_LIMITS)}!A${row}:B${row}`, [[category, amount]]);
}

export type LimitAlert = { category: string; spent: number; limit: number; pct: number };

export function limitAlerts(byCategory: Record<string, number>, limits: Record<string, number>, threshold = 0.8) {
  const out: LimitAlert[] = [];
  for (const [category, limit] of Object.entries(limits)) {
    const spent = byCategory[category] ?? 0;
    if (spent / limit >= threshold) out.push({ category, spent, limit, pct: spent / limit });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

export async function removeLimit(category: string) {
  await ensureSheet(SHEET_LIMITS, HEAD);
  const rows = await getValues(`${q(SHEET_LIMITS)}!A:A`);
  const idx = rows
    .map((r, i) => (String(r[0] ?? "").trim() === category && i > 0 ? i : -1))
    .filter((i) => i >= 0)
    .sort((a, b) => b - a);
  if (!idx.length) return;
  const sheetId = await sheetIdByTitle(SHEET_LIMITS);
  await batchUpdate(idx.map((i) => ({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } } })));
}

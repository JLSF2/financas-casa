import { listCategories, norm, SHEET_CATEGORIES, SHEET_EXPENSES } from "./data";
import { SHEET_FIXED } from "./fixed";
import { SHEET_LIMITS } from "./limits";
import { appendValues, batchUpdate, batchUpdateValues, getValues, sheetIdByTitle, sheetTitles } from "./sheets";
import { q } from "./store";

function clean(name: unknown) {
  const s = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return s ? s[0].toLocaleUpperCase("pt-BR") + s.slice(1) : s;
}

export async function addCategory(raw: unknown) {
  const name = clean(raw);
  if (!name) throw new Error("Digite o nome da categoria");
  const cats = await listCategories();
  const dup = cats.find((c) => norm(c) === norm(name));
  if (dup) return dup;
  // Insere antes de "Outros", se existir, para "Outros" continuar no fim.
  const rows = await getValues(`${q(SHEET_CATEGORIES)}!A:A`);
  const outros = rows.findIndex((r, i) => i > 0 && norm(String(r[0] ?? "")) === "outros");
  if (outros > 0) {
    const sheetId = await sheetIdByTitle(SHEET_CATEGORIES);
    await batchUpdate([{ insertDimension: { range: { sheetId, dimension: "ROWS", startIndex: outros, endIndex: outros + 1 }, inheritFromBefore: true } }]);
    await batchUpdateValues([{ range: `${q(SHEET_CATEGORIES)}!A${outros + 1}`, values: [[name]] }]);
  } else {
    await appendValues(`${q(SHEET_CATEGORIES)}!A:A`, [[name]]);
  }
  return name;
}

/** Troca o nome na aba Categorias e também nos lançamentos, gastos fixos e limites. */
export async function renameCategory(fromRaw: unknown, toRaw: unknown) {
  const from = clean(fromRaw), to = clean(toRaw);
  if (!from || !to) throw new Error("Nome inválido");
  if (from === to) return;
  const cats = await listCategories();
  if (cats.some((c) => c !== from && norm(c) === norm(to))) throw new Error(`Já existe a categoria "${to}"`);
  const titles = await sheetTitles();
  const targets: [string, string][] = [
    [SHEET_CATEGORIES, "A"],
    [SHEET_EXPENSES, "C"],
    [SHEET_FIXED, "C"],
    [SHEET_LIMITS, "A"],
  ];
  const data: { range: string; values: string[][] }[] = [];
  for (const [title, col] of targets) {
    if (!titles.includes(title)) continue;
    const rows = await getValues(`${q(title)}!${col}:${col}`);
    rows.forEach((r, i) => {
      if (i > 0 && String(r[0] ?? "").trim() === from) data.push({ range: `${q(title)}!${col}${i + 1}`, values: [[to]] });
    });
  }
  await batchUpdateValues(data);
  return data.length;
}

/** Remove da lista (e o limite dela). Lançamentos antigos continuam com o nome. */
export async function removeCategory(raw: unknown) {
  const name = clean(raw);
  const cats = await listCategories();
  if (cats.length <= 1) throw new Error("Precisa ficar pelo menos uma categoria");
  const titles = await sheetTitles();
  for (const title of [SHEET_CATEGORIES, SHEET_LIMITS]) {
    if (!titles.includes(title)) continue;
    const rows = await getValues(`${q(title)}!A:A`);
    const idx = rows.map((r, i) => (i > 0 && String(r[0] ?? "").trim() === name ? i : -1)).filter((i) => i >= 0).sort((a, b) => b - a);
    if (!idx.length) continue;
    const sheetId = await sheetIdByTitle(title);
    await batchUpdate(idx.map((i) => ({ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } } })));
  }
}

export async function categoryUsage(): Promise<Record<string, number>> {
  const rows = await getValues(`${q(SHEET_EXPENSES)}!C2:C`);
  const out: Record<string, number> = {};
  for (const r of rows) {
    const c = String(r[0] ?? "").trim();
    if (c) out[c] = (out[c] ?? 0) + 1;
  }
  return out;
}

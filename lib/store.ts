import { batchUpdate, getValues, sheetTitles, updateValues } from "./sheets";

export const q = (s: string) => `'${s}'`;

const ensured = new Set<string>();

/** Cria a aba com o cabeçalho se ainda não existir (e completa o cabeçalho se faltar coluna). */
export async function ensureSheet(title: string, headers: string[]) {
  if (ensured.has(title)) return;
  const titles = await sheetTitles();
  if (!titles.includes(title)) {
    try {
      await batchUpdate([{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }]);
    } catch (e) {
      // outra requisição pode ter criado ao mesmo tempo
      if (!String(e).includes("already exists")) throw e;
    }
    await updateValues(`${q(title)}!A1`, [headers]);
  } else {
    const [cur = []] = await getValues(`${q(title)}!1:1`);
    if (cur.length < headers.length) {
      const col = String.fromCharCode(65 + cur.length);
      await updateValues(`${q(title)}!${col}1`, [headers.slice(cur.length)]);
    }
  }
  ensured.add(title);
}

// ---------- Config (chave/valor) ----------
export const SHEET_CONFIG = "Config";

export async function getConfig(): Promise<Record<string, string>> {
  await ensureSheet(SHEET_CONFIG, ["Chave", "Valor", "Descrição"]);
  const rows = await getValues(`${q(SHEET_CONFIG)}!A2:B`);
  const out: Record<string, string> = {};
  for (const r of rows) if (r[0]) out[String(r[0])] = String(r[1] ?? "");
  return out;
}

export async function setConfig(key: string, value: string, description = "") {
  await ensureSheet(SHEET_CONFIG, ["Chave", "Valor", "Descrição"]);
  const rows = await getValues(`${q(SHEET_CONFIG)}!A:A`);
  const i = rows.findIndex((r) => String(r[0] ?? "") === key);
  const row = i >= 0 ? i + 1 : rows.length + 1;
  await updateValues(`${q(SHEET_CONFIG)}!A${row}:C${row}`, [[key, value, description]]);
}

export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const t = v.replace(/[^\d,.-]/g, "");
    const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

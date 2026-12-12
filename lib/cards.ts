import { SHEET_EXPENSES } from "./data";
import { SHEET_FIXED } from "./fixed";
import { batchUpdate, batchUpdateValues, getValues, sheetIdByTitle, sheetTitles, updateValues } from "./sheets";
import { ensureSheet, getConfig, num, q } from "./store";
import { formatDays, formatHours, parseDays, parseHours, type ReminderHours } from "../components/reminderRules";

export const SHEET_CARDS = "Cartões";
const HEAD = ["ID", "Nome", "Dono", "Dia do fechamento", "Dia do vencimento", "Dias de aviso", "Horários de aviso", "Avisar virada"];

export type Card = { row: number; id: string; name: string; owner: string; closingDay: number; dueDay: number; remindDays: number[]; remindHours: ReminderHours; notifyTurn: boolean };

const day = (v: unknown) => Math.min(Math.max(Math.round(num(v)) || 1, 1), 31);

export async function listCards(): Promise<Card[]> {
  await ensureSheet(SHEET_CARDS, HEAD);
  const rows = await getValues(`${q(SHEET_CARDS)}!A2:H`);
  const cards = rows
    .map((r, i) => ({ row: i + 2, id: String(r[0] ?? ""), name: String(r[1] ?? "").trim(), owner: String(r[2] ?? ""), closingDay: day(r[3]), dueDay: day(r[4]), remindDays: parseDays(r[5]), remindHours: parseHours(r[6]), notifyTurn: !/^(n|não|nao|false|0)$/i.test(String(r[7] ?? "").trim()) }))
    .filter((c) => c.name);
  if (cards.length) return cards;
  // Quem já tinha configurado um cartão só (versão anterior) ganha ele como "Cartão principal".
  const cfg = await getConfig();
  const closing = Number(cfg["cartao_dia_fechamento"]);
  if (closing) {
    await saveCard({ name: "Cartão principal", owner: "", closingDay: closing, dueDay: Number(cfg["cartao_dia_vencimento"]) || closing });
    return listCards();
  }
  return [];
}

export async function saveCard(c: { row?: number; name: string; owner: string; closingDay: number; dueDay: number; remindDays?: number[]; remindHours?: ReminderHours; notifyTurn?: boolean }) {
  await ensureSheet(SHEET_CARDS, HEAD);
  const name = c.name.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!name) throw new Error("Dê um nome ao cartão");
  const cards = (await getValues(`${q(SHEET_CARDS)}!A2:B`)).map((r, i) => ({ row: i + 2, name: String(r[1] ?? "").trim() }));
  if (cards.some((x) => x.row !== c.row && x.name.toLowerCase() === name.toLowerCase())) throw new Error(`Já existe um cartão chamado "${name}"`);
  const values = [name, c.owner, day(c.closingDay), day(c.dueDay), formatDays(c.remindDays ?? []), c.remindHours ? formatHours(c.remindHours) : "", c.notifyTurn === false ? "Não" : "Sim"];
  if (c.row) {
    const old = cards.find((x) => x.row === c.row)?.name;
    await updateValues(`${q(SHEET_CARDS)}!B${c.row}:H${c.row}`, [values]);
    if (old && old !== name) await renameInSheets(old, name);
    return;
  }
  const row = (await getValues(`${q(SHEET_CARDS)}!A:A`)).length + 1;
  await updateValues(`${q(SHEET_CARDS)}!A${row}:H${row}`, [[Math.random().toString(36).slice(2, 8), ...values]]);
}

/** Ao renomear um cartão, troca o nome nos lançamentos e gastos fixos (coluna J). */
async function renameInSheets(from: string, to: string) {
  const titles = await sheetTitles();
  const data: { range: string; values: string[][] }[] = [];
  for (const t of [SHEET_EXPENSES, SHEET_FIXED]) {
    if (!titles.includes(t)) continue;
    const rows = await getValues(`${q(t)}!J:J`);
    rows.forEach((r, i) => {
      if (i > 0 && String(r[0] ?? "").trim() === from) data.push({ range: `${q(t)}!J${i + 1}`, values: [[to]] });
    });
  }
  await batchUpdateValues(data);
}

export async function removeCard(row: number) {
  const sheetId = await sheetIdByTitle(SHEET_CARDS);
  await batchUpdate([{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }]);
}

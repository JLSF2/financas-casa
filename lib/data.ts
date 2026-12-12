import { appendValues, batchUpdate, getValues, sheetIdByTitle, updateValues } from "./sheets";
import { nowStamp, serialToISO } from "./dates";

export const SHEET_EXPENSES = "Lançamentos";
export const SHEET_BUDGET = "Orçamento";
export const SHEET_CATEGORIES = "Categorias";

import { ensureSheet, getConfig, q, setConfig } from "./store";

export type Expense = {
  row: number; // linha na planilha (para excluir)
  date: string; // YYYY-MM-DD
  description: string;
  category: string;
  amount: number;
  paidBy: string;
  method: string;
  origin?: string; // coluna H: "fixo:<id>:<mês>" ou "parc:<grupo>:<n>/<total>"
  receipt?: string; // coluna I: caminho do comprovante no Vercel Blob
  card?: string; // coluna J: nome do cartão
};

export type NewExpense = Omit<Expense, "row">;

export const EXPENSE_HEADERS = [
  "Data", "Descrição", "Categoria", "Valor (R$)", "Quem pagou", "Forma de pagamento", "Registrado em", "Origem", "Comprovante", "Cartão",
];

function toISO(v: unknown): string | null {
  if (typeof v === "number") return serialToISO(v);
  if (typeof v === "string") {
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // dd/mm/aaaa digitado à mão
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }
  return null;
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", "."));
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

export async function listExpenses(month?: string): Promise<Expense[]> {
  const rows = await getValues(`${q(SHEET_EXPENSES)}!A2:J`);
  const out: Expense[] = [];
  rows.forEach((r, i) => {
    const e = rowToExpense(r, i + 2);
    if (e && (!month || e.date.startsWith(month))) out.push(e);
  });
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.row - a.row));
}

const row = (e: NewExpense) => [
  e.date, e.description, e.category, e.amount, e.paidBy, e.method, nowStamp(), e.origin ?? "", e.receipt ?? "", e.card ?? "",
];

export async function addExpense(e: NewExpense) {
  await addExpenses([e]);
}

export async function addExpenses(list: NewExpense[]) {
  if (!list.length) return;
  await ensureSheet(SHEET_EXPENSES, EXPENSE_HEADERS);
  await appendValues(`${q(SHEET_EXPENSES)}!A:J`, list.map(row));
}

function rowToExpense(r: unknown[], row: number): Expense | null {
  const date = toISO(r[0]);
  if (!date) return null;
  return {
    row,
    date,
    description: String(r[1] ?? ""),
    category: String(r[2] ?? "Outros") || "Outros",
    amount: toNumber(r[3]),
    paidBy: String(r[4] ?? ""),
    method: String(r[5] ?? ""),
    origin: String(r[7] ?? "") || undefined,
    card: String(r[9] ?? "") || undefined,
    receipt: String(r[8] ?? "") || undefined,
  };
}

export async function getExpense(row: number): Promise<Expense | null> {
  const [r] = await getValues(`${q(SHEET_EXPENSES)}!A${row}:J${row}`);
  return r ? rowToExpense(r, row) : null;
}

async function assertSameRow(row: number, expected: { date: string; amount: number }) {
  const cur = await getExpense(row);
  if (!cur || cur.date !== expected.date || Math.abs(cur.amount - expected.amount) > 0.001) {
    throw new Error("A planilha mudou. Atualize a página e tente de novo.");
  }
}

export async function updateExpense(row: number, expected: { date: string; amount: number }, e: NewExpense) {
  await assertSameRow(row, expected);
  await updateValues(`${q(SHEET_EXPENSES)}!A${row}:F${row}`, [
    [e.date, e.description, e.category, e.amount, e.paidBy, e.method],
  ]);
  if (e.receipt !== undefined) await updateValues(`${q(SHEET_EXPENSES)}!I${row}`, [[e.receipt]]);
  if (e.card !== undefined) await updateValues(`${q(SHEET_EXPENSES)}!J${row}`, [[e.card]]);
}

export async function deleteExpense(row: number, expected: { date: string; amount: number }) {
  // Confere se a linha ainda é o mesmo lançamento antes de apagar.
  await assertSameRow(row, expected);
  const sheetId = await sheetIdByTitle(SHEET_EXPENSES);
  await batchUpdate([
    { deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: row - 1, endIndex: row } } },
  ]);
}

// Categorias que o app garante que existam na aba Categorias (são adicionadas uma vez se faltarem).
const REQUIRED_CATEGORIES = ["Utensílios domésticos", "Eletrodomésticos e móveis"];
export const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

let defaultsDone = false;

export async function listCategories(): Promise<string[]> {
  const rows = await getValues(`${q(SHEET_CATEGORIES)}!A2:A`);
  const cats = [...new Set(rows.map((r) => String(r[0] ?? "").trim()).filter(Boolean))];
  // As categorias padrão novas entram uma única vez; se vocês removerem depois, não voltam.
  if (!defaultsDone) {
    try {
      const cfg = await getConfig();
      if (cfg["categorias_padrao_v1"] !== "ok") {
        const have = new Set(cats.map(norm));
        const missing = REQUIRED_CATEGORIES.filter((c) => !have.has(norm(c)));
        if (missing.length) {
          await appendValues(`${q(SHEET_CATEGORIES)}!A:A`, missing.map((c) => [c]));
          const i = cats.findIndex((c) => norm(c) === "outros");
          if (i >= 0) cats.splice(i, 0, ...missing);
          else cats.push(...missing);
        }
        await setConfig("categorias_padrao_v1", "ok", "Categorias padrão já adicionadas (não mexer)");
      }
      defaultsDone = true;
    } catch (e) {
      console.error("Não foi possível conferir categorias padrão:", e);
    }
  }
  return cats.length ? cats : ["Outros"];
}

export type Budget = { month: string; amount: number; row: number };

export async function listBudgets(): Promise<Budget[]> {
  const rows = await getValues(`${q(SHEET_BUDGET)}!A2:B`);
  const out: Budget[] = [];
  rows.forEach((r, i) => {
    const iso = toISO(r[0]);
    if (!iso) return;
    out.push({ month: iso.slice(0, 7), amount: toNumber(r[1]), row: i + 2 });
  });
  return out;
}

export async function getBudget(month: string): Promise<number> {
  const all = await listBudgets();
  return all.find((b) => b.month === month)?.amount ?? 0;
}

export async function setBudget(month: string, amount: number) {
  const all = await listBudgets();
  const found = all.find((b) => b.month === month);
  if (found) {
    await updateValues(`${q(SHEET_BUDGET)}!B${found.row}`, [[amount]]);
    return;
  }
  const rows = await getValues(`${q(SHEET_BUDGET)}!A:A`);
  const r = rows.length + 1;
  const L = q(SHEET_EXPENSES);
  await updateValues(`${q(SHEET_BUDGET)}!A${r}:E${r}`, [
    [
      `${month}-01`,
      amount,
      `=SUMIFS(${L}!$D:$D,${L}!$A:$A,">="&A${r},${L}!$A:$A,"<="&EOMONTH(A${r},0))`,
      `=B${r}-C${r}`,
      `=IF(N(B${r})=0,0,C${r}/B${r})`,
    ],
  ]);
}

export function people(): string[] {
  return (process.env.PEOPLE ?? "Eu,Esposa")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const PAYMENT_METHODS = ["Pix", "Cartão", "Dinheiro", "Mensalidade"];

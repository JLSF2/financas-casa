import { addExpenses, listExpenses, type NewExpense } from "./data";
import { daysInMonth, todayISO } from "./dates";
import { getValues, updateValues } from "./sheets";
import { ensureSheet, num, q } from "./store";
import { formatDays, formatHours, parseDays, parseHours, type ReminderHours } from "../components/reminderRules";

export const SHEET_FIXED = "Fixos";
const HEAD = ["ID", "Descrição", "Categoria", "Valor (R$)", "Dia do mês", "Quem paga", "Forma de pagamento", "Ativo", "Último mês lançado", "Cartão", "Duração (meses)", "Meses lançados", "Dia do vencimento", "Dias de aviso", "Horários de aviso"];

export type Fixed = {
  row: number;
  id: string;
  description: string;
  category: string;
  amount: number;
  day: number;
  paidBy: string;
  method: string;
  active: boolean;
  lastMonth: string;
  card: string;
  /** 0 = sem prazo */
  months: number;
  launched: number;
  /** 0 = sem lembrete de vencimento */
  dueDay: number;
  /** dias antes do vencimento para avisar; vazio = padrão */
  remindDays: number[];
  remindHours: ReminderHours;
};

/** O fixo já foi lançado todas as vezes previstas? */
export const isFinished = (f: Pick<Fixed, "months" | "launched">) => f.months > 0 && f.launched >= f.months;

export async function listFixed(): Promise<Fixed[]> {
  await ensureSheet(SHEET_FIXED, HEAD);
  const rows = await getValues(`${q(SHEET_FIXED)}!A2:O`);
  const out: Fixed[] = [];
  rows.forEach((r, i) => {
    if (!r[1]) return;
    out.push({
      row: i + 2,
      id: String(r[0] || `L${i + 2}`),
      description: String(r[1]),
      category: String(r[2] ?? "Outros") || "Outros",
      amount: num(r[3]),
      day: Math.min(Math.max(Math.round(num(r[4])) || 1, 1), 31),
      paidBy: String(r[5] ?? ""),
      method: String(r[6] ?? ""),
      active: !/^(n|não|nao|false|0)$/i.test(String(r[7] ?? "Sim").trim()),
      lastMonth: String(r[8] ?? ""),
      card: String(r[9] ?? ""),
      months: Math.max(Math.round(num(r[10])) || 0, 0),
      launched: Math.max(Math.round(num(r[11])) || 0, 0),
      dueDay: Math.min(Math.max(Math.round(num(r[12])) || 0, 0), 31),
      remindDays: parseDays(r[13]),
      remindHours: parseHours(r[14]),
    });
  });
  return out;
}

export async function saveFixed(f: Omit<Fixed, "row" | "id" | "lastMonth" | "card" | "months" | "launched" | "dueDay" | "remindDays" | "remindHours"> & { row?: number; card?: string; months?: number; dueDay?: number; remindDays?: number[]; remindHours?: ReminderHours }) {
  const remind = formatDays(f.remindDays ?? []);
  const remindH = f.remindHours ? formatHours(f.remindHours) : "";
  const due = f.dueDay && f.dueDay >= 1 && f.dueDay <= 31 ? f.dueDay : "";
  const months = f.months && f.months > 0 ? f.months : "";
  await ensureSheet(SHEET_FIXED, HEAD);
  const values = [f.description, f.category, f.amount, f.day, f.paidBy, f.method, f.active ? "Sim" : "Não"];
  if (f.row) {
    await updateValues(`${q(SHEET_FIXED)}!B${f.row}:H${f.row}`, [values]);
    await updateValues(`${q(SHEET_FIXED)}!J${f.row}:K${f.row}`, [[f.card ?? "", months]]);
    await updateValues(`${q(SHEET_FIXED)}!M${f.row}:O${f.row}`, [[due, remind, remindH]]);
    return;
  }
  const rows = await getValues(`${q(SHEET_FIXED)}!A:A`);
  const row = rows.length + 1;
  const id = Math.random().toString(36).slice(2, 8);
  // "Último mês lançado" começa vazio: o gasto entra no mês atual se o dia já passou.
  await updateValues(`${q(SHEET_FIXED)}!A${row}:O${row}`, [[id, ...values, "", f.card ?? "", months, 0, due, remind, remindH]]);
}

/** Lança os gastos fixos do mês cujo dia já chegou. Pode rodar várias vezes sem duplicar. */
export async function runFixed(today = todayISO()): Promise<NewExpense[]> {
  const month = today.slice(0, 7);
  const dayNow = Number(today.slice(8, 10));
  const fixed = (await listFixed()).filter((f) => f.active && f.lastMonth < month && !isFinished(f));
  if (!fixed.length) return [];
  const existing = new Set((await listExpenses(month)).map((e) => e.origin).filter(Boolean));
  const toAdd: NewExpense[] = [];
  const done: Fixed[] = [];
  for (const f of fixed) {
    const day = Math.min(f.day, daysInMonth(month));
    if (dayNow < day) continue;
    const origin = `fixo:${f.id}:${month}`;
    done.push(f);
    if (existing.has(origin)) continue;
    toAdd.push({
      date: `${month}-${String(day).padStart(2, "0")}`,
      description: f.description,
      category: f.category,
      amount: f.amount,
      paidBy: f.paidBy,
      method: f.method,
      origin,
      card: f.card || undefined,
    });
  }
  await addExpenses(toAdd);
  for (const f of done) {
    await updateValues(`${q(SHEET_FIXED)}!I${f.row}`, [[month]]);
    await updateValues(`${q(SHEET_FIXED)}!L${f.row}`, [[f.launched + 1]]);
  }
  return toAdd;
}

export type UpcomingFixed = {
  id: string; description: string; category: string; amount: number; date: string;
  paidBy: string; method: string; card: string; overdue: boolean;
};

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1;

/**
 * Fixos que ainda vão entrar no mês (o dia não chegou ou o lançamento ainda não rodou).
 * Servem para o Painel descontar do orçamento antes do lançamento de fato.
 * Não inclui o que já está na planilha (mesma origem fixo:<id>:<mês>), então nunca conta duas vezes.
 */
export async function upcomingFixed(month: string, existingOrigins: Set<string>, today = todayISO()): Promise<UpcomingFixed[]> {
  const cur = today.slice(0, 7);
  if (month < cur) return []; // meses passados não são lançados retroativamente
  const out: UpcomingFixed[] = [];
  for (const f of await listFixed()) {
    if (!f.active || f.lastMonth >= month || isFinished(f)) continue;
    if (existingOrigins.has(`fixo:${f.id}:${month}`)) continue;
    if (f.months > 0) {
      // quantos lançamentos ainda faltam até o mês pedido (inclusive)
      const needed = monthIndex(month) - monthIndex(cur) + 1 - (f.lastMonth >= cur ? 1 : 0);
      if (needed > f.months - f.launched) continue;
    }
    const day = Math.min(f.day, daysInMonth(month));
    const date = `${month}-${String(day).padStart(2, "0")}`;
    out.push({
      id: f.id, description: f.description, category: f.category, amount: f.amount, date,
      paidBy: f.paidBy, method: f.method, card: f.card, overdue: date <= today,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

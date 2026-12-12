// Lembretes de vencimento: gastos fixos com dia de vencimento e faturas dos cartões.
// O cron diário (8h) chama sendReminders(); a tela /vencimentos lista e marca como pago.
import { groupBills } from "../components/bills";
import { listCards } from "./cards";
import { listExpenses } from "./data";
import { daysInMonth, nowStamp, todayISO } from "./dates";
import { isFinished, listFixed } from "./fixed";
import { sendTo } from "./push";
import { DEFAULT_HOURS, defaultDays, formatHours, hoursOn, parseHours, type ReminderHours } from "../components/reminderRules";
import { appendValues, getValues, sheetIdByTitle, batchUpdate } from "./sheets";
import { ensureSheet, getConfig, q, setConfig } from "./store";

export const SHEET_PAID = "Pagamentos";
const HEAD = ["Chave", "Descrição", "Valor (R$)", "Vencimento", "Pago em", "Quem marcou"];

export type Due = {
  key: string; // fixo:<id>:<AAAA-MM> ou fatura:<cartãoId>:<AAAA-MM do fechamento>
  kind: "fixo" | "fatura";
  title: string;
  amount: number;
  dueDate: string;
  who: string; // quem paga / dono do cartão
  paid: boolean;
  daysLeft: number;
  /** dias escolhidos para esta conta; vazio = padrão */
  remindDays: number[];
  remindHours: ReminderHours;
};

export type ReminderSettings = { daysBefore: number; to: "dono" | "todos"; hours: ReminderHours };

const isCard = (m: string) => /^(cart[aã]o|cr[eé]dito)$/i.test(m.trim());
const clamp = (month: string, day: number) => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
function shift(month: string, k: number) {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + k, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getReminderSettings(): Promise<ReminderSettings> {
  const c = await getConfig();
  const n = Number(c["lembrete_dias_antes"]);
  const hours = parseHours(c["lembrete_horarios"]);
  return {
    daysBefore: Number.isInteger(n) && n >= 0 && n <= 15 ? n : 3,
    to: c["lembrete_para"] === "dono" ? "dono" : "todos",
    hours: hours.base.length ? hours : DEFAULT_HOURS,
  };
}

export async function setReminderSettings(s: ReminderSettings) {
  await setConfig("lembrete_dias_antes", String(s.daysBefore), "Quantos dias antes do vencimento avisar");
  await setConfig("lembrete_para", s.to, "dono = só quem paga / dono do cartão; todos = os dois");
  await setConfig("lembrete_horarios", formatHours(s.hours.base.length ? s.hours : DEFAULT_HOURS), "Horários padrão dos lembretes (ex.: 8,19|12 = 8h e 19h; +12h no dia do vencimento)");
}

async function paidKeys(): Promise<Map<string, number>> {
  await ensureSheet(SHEET_PAID, HEAD);
  const rows = await getValues(`${q(SHEET_PAID)}!A2:A`);
  const m = new Map<string, number>();
  rows.forEach((r, i) => r[0] && m.set(String(r[0]), i + 2));
  return m;
}

/** Vencimentos de `from` até `to` (inclusive), pagos ou não. */
export async function listDues(today = todayISO(), back = 10, ahead = 35): Promise<Due[]> {
  const from = shiftDays(today, -back);
  const to = shiftDays(today, ahead);
  const [fixed, cards, all, paid] = await Promise.all([listFixed(), listCards(), listExpenses(), paidKeys()]);
  const out: Due[] = [];
  const cur = today.slice(0, 7);
  for (const f of fixed) {
    if (!f.dueDay || !f.active) continue;
    for (const k of [-1, 0, 1, 2]) {
      const month = shift(cur, k);
      if (isFinished(f) && f.lastMonth < month) continue; // já terminou a duração
      if (k > 0 && f.months > 0 && k + (f.lastMonth >= cur ? 0 : 1) > f.months - f.launched) continue;
      const dueDate = clamp(month, f.dueDay);
      if (dueDate < from || dueDate > to) continue;
      const key = `fixo:${f.id}:${month}`;
      out.push({ key, kind: "fixo", title: f.description, amount: f.amount, dueDate, who: f.paidBy, paid: paid.has(key), daysLeft: diffDays(today, dueDate), remindDays: f.remindDays, remindHours: f.remindHours });
    }
  }
  const cardExp = all.filter((e) => isCard(e.method));
  const names = new Set(cards.map((c) => c.name));
  for (const c of cards) {
    const mine = cardExp.filter((e) => (e.card && names.has(e.card) ? e.card === c.name : cards.length === 1));
    for (const b of groupBills(mine, c.closingDay, c.dueDay)) {
      if (!b.dueDate || b.dueDate < from || b.dueDate > to || b.total <= 0) continue;
      const key = `fatura:${c.id}:${b.closeMonth}`;
      out.push({ key, kind: "fatura", title: `Fatura ${c.name}`, amount: Math.round(b.total * 100) / 100, dueDate: b.dueDate, who: c.owner, paid: paid.has(key), daysLeft: diffDays(today, b.dueDate), remindDays: c.remindDays, remindHours: c.remindHours });
    }
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}

function shiftDays(iso: string, k: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + k);
  return d.toISOString().slice(0, 10);
}

export async function markPaid(key: string, paid: boolean, info: { title: string; amount: number; dueDate: string }, who = "") {
  const keys = await paidKeys();
  const row = keys.get(key);
  if (paid && !row) {
    await appendValues(`${q(SHEET_PAID)}!A:F`, [[key, info.title, info.amount, info.dueDate, nowStamp(), who]]);
  } else if (!paid && row) {
    const sheetId = await sheetIdByTitle(SHEET_PAID);
    await batchUpdate([{ deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }]);
  }
}

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
const when = (d: number) => (d === 0 ? "vence hoje" : d === 1 ? "vence amanhã" : d > 1 ? `vence em ${d} dias` : `venceu há ${-d} ${d === -1 ? "dia" : "dias"}`);

/** Quais vencimentos avisar agora: nos dias e horários escolhidos para a conta (ou no padrão), se não foi pago. */
export function dueNow(dues: Due[], s: Pick<ReminderSettings, "daysBefore" | "hours">, hour: number) {
  const fallback = defaultDays(s.daysBefore);
  return dues.filter((d) => !d.paid
    && (d.remindDays.length ? d.remindDays : fallback).includes(d.daysLeft)
    && hoursOn(d.remindHours, s.hours, d.daysLeft).includes(hour));
}

export async function sendReminders(today = todayISO(), hour = 8) {
  const settings = await getReminderSettings();
  const items = dueNow(await listDues(today), settings, hour);
  if (!items.length) return { items: 0 };
  // Agrupa por destinatário: uma notificação por pessoa, com tudo que vence.
  const groups = new Map<string, Due[]>();
  for (const d of items) {
    const to = settings.to === "dono" && d.who ? d.who : "";
    groups.set(to, [...(groups.get(to) ?? []), d]);
  }
  const results = [];
  for (const [to, list] of groups) {
    const title = list.length === 1 ? `${list[0].title} ${when(list[0].daysLeft)}` : `${list.length} contas para pagar`;
    const body = list.length === 1
      ? `${brl(list[0].amount)} · vencimento ${list[0].dueDate.split("-").reverse().join("/")}. Toque para marcar como pago.`
      : list.map((d) => `${d.title}: ${brl(d.amount)}, ${when(d.daysLeft)}`).join("\n");
    results.push({ to: to || "todos", ...(await sendTo(to || null, { title, body, url: "/vencimentos" })) });
  }
  return { items: items.length, results };
}

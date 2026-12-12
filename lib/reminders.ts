// Lembretes de vencimento: gastos fixos com dia de vencimento e faturas dos cartões.
// O cron diário (8h) chama sendReminders(); a tela /vencimentos lista e marca como pago.
import { groupBills } from "../components/bills";
import { listCards } from "./cards";
import { listExpenses } from "./data";
import { daysInMonth, nowStamp, todayISO } from "./dates";
import { isFinished, listFixed } from "./fixed";
import { sendTo } from "./push";
import { findAnomalies } from "./anomalies";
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
    // Toda fatura tem vencimento, mesmo sem compras da casa nela: o app só registra os gastos da casa,
    // então o valor aqui é só a parte da casa (não é o total real da fatura).
    const household = new Map(groupBills(mine, c.closingDay, c.dueDay).map((b) => [b.closeMonth, b.total]));
    for (const k of [-2, -1, 0, 1, 2]) {
      const closeMonth = shift(cur, k);
      const dueMonth = c.dueDay <= c.closingDay ? shift(closeMonth, 1) : closeMonth;
      const dueDate = clamp(dueMonth, c.dueDay);
      if (dueDate < from || dueDate > to) continue;
      // Fatura vencida há mais de 1 dia some da lista (o app não sabe se foi paga por fora).
      if (diffDays(today, dueDate) < -1) continue;
      const key = `fatura:${c.id}:${closeMonth}`;
      out.push({ key, kind: "fatura", title: `Fatura ${c.name}`, amount: Math.round((household.get(closeMonth) ?? 0) * 100) / 100, dueDate, who: c.owner, paid: paid.has(key), daysLeft: diffDays(today, dueDate), remindDays: c.remindDays, remindHours: c.remindHours });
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
      ? `${list[0].kind === "fixo" ? `${brl(list[0].amount)} · ` : ""}vencimento ${list[0].dueDate.split("-").reverse().join("/")}. Toque para marcar como pago.`
      : list.map((d) => `${d.title}${d.kind === "fixo" ? `: ${brl(d.amount)},` : ""} ${when(d.daysLeft)}`).join("\n");
    results.push({ to: to || "todos", ...(await sendTo(to || null, { title, body, url: "/vencimentos" })) });
  }
  return { items: items.length, results };
}

/**
 * Aviso de "virada" do cartão: no dia seguinte ao fechamento (compras até o dia do fechamento entram
 * na fatura dele; a partir do dia seguinte, na próxima). Vai às 8h, uma vez, para quem tem a opção ligada.
 */
export async function cardTurnovers(today = todayISO()) {
  const yesterday = shiftDays(today, -1);
  const [cards, all] = await Promise.all([listCards(), listExpenses()]);
  const names = new Set(cards.map((c) => c.name));
  const cardExp = all.filter((e) => isCard(e.method));
  const out: { card: string; owner: string; total: number; dueDate: string | null }[] = [];
  for (const c of cards) {
    if (!c.notifyTurn) continue;
    const closeDate = clamp(yesterday.slice(0, 7), c.closingDay);
    if (closeDate !== yesterday) continue;
    const mine = cardExp.filter((e) => (e.card && names.has(e.card) ? e.card === c.name : cards.length === 1));
    const bill = groupBills(mine, c.closingDay, c.dueDay).find((b) => b.closeDate === yesterday);
    const dueMonth = c.dueDay <= c.closingDay ? shift(yesterday.slice(0, 7), 1) : yesterday.slice(0, 7);
    out.push({ card: c.name, owner: c.owner, total: Math.round((bill?.total ?? 0) * 100) / 100, dueDate: bill?.dueDate ?? clamp(dueMonth, c.dueDay) });
  }
  return out;
}

export async function sendCardTurnovers(today = todayISO()) {
  const list = await cardTurnovers(today);
  if (!list.length) return { cards: 0 };
  const settings = await getReminderSettings();
  const results = [];
  for (const t of list) {
    const due = t.dueDate ? ` e vence em ${t.dueDate.split("-").reverse().slice(0, 2).join("/")}` : "";
    const body = `A fatura fechou${due}. Compras de hoje já vão para a próxima fatura.`;
    results.push(await sendTo(settings.to === "dono" && t.owner ? t.owner : null, { title: `Hoje o ${t.card} virou`, body, url: "/fatura" }));
  }
  return { cards: list.length, results };
}

/** Avisa no celular quando uma categoria passa do padrão: uma vez por categoria por mês, às 8h. */
export async function sendAnomalyAlerts(today = todayISO()) {
  const month = today.slice(0, 7);
  const list = findAnomalies(await listExpenses(), month, today);
  if (!list.length) return { sent: 0 };
  const cfg = await getConfig();
  const [m, done = ""] = String(cfg["anomalias_avisadas"] ?? "").split(":");
  const already = new Set(m === month ? done.split("|").filter(Boolean) : []);
  const fresh = list.filter((a) => !already.has(a.category));
  if (!fresh.length) return { sent: 0 };
  for (const a of fresh) already.add(a.category);
  await setConfig("anomalias_avisadas", `${month}:${[...already].join("|")}`, "Categorias já avisadas como fora do padrão neste mês");
  const line = (a: (typeof fresh)[number]) =>
    `${a.category} está ${Math.round(a.pct * 100)}% acima da média (${brl(a.spent)} vs ${brl(a.avg)} ${a.months === 1 ? "no mês passado" : `por mês nos últimos ${a.months} meses`}).`;
  const title = fresh.length === 1 ? `Gasto fora do padrão: ${fresh[0].category}` : `${fresh.length} categorias fora do padrão`;
  return { categories: fresh.map((a) => a.category), ...(await sendTo(null, { title, body: fresh.map(line).join("\n"), url: "/" })) };
}

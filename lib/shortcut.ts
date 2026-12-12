// Atalhos do iPhone: lançar gasto pela Siri e widget com quanto falta no mês.
// Cada pessoa tem um código (token) próprio, guardado na aba Config.
import { addExpense, getBudget, listCategories, listExpenses, norm, people, type Expense } from "./data";
import { listCards } from "./cards";
import { upcomingFixed } from "./fixed";
import { forecastMonth } from "./forecast";
import { placeKey } from "./places";
import { daysInMonth, todayISO } from "./dates";
import { getConfig, setConfig } from "./store";

const KEY = (who: string) => `atalho_token:${who}`;
const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

export async function tokenOf(who: string): Promise<string | null> {
  return (await getConfig())[KEY(who)] || null;
}

export async function newToken(who: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const token = Buffer.from(bytes).toString("base64url");
  await setConfig(KEY(who), token, `Código dos atalhos do iPhone de ${who} (trocar invalida o antigo)`);
  return token;
}

/** Quem é o dono do código; null se não existe. */
export async function personByToken(token: string | null): Promise<string | null> {
  if (!token || token.length < 16) return null;
  const cfg = await getConfig();
  for (const p of people()) if (cfg[KEY(p)] && cfg[KEY(p)] === token) return p;
  return null;
}

// ---------- Interpretar o que foi falado ----------

const WORD_NUMBERS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600,
  setecentos: 700, oitocentos: 800, novecentos: 900, mil: 1000,
};

/** "50 reais", "R$ 50,90", "1.234,56", "50 reais e 90 centavos", "cinquenta reais". */
export function parseAmount(text: string): { amount: number; rest: string } | null {
  let t = text.replace(/\s+/g, " ");
  const m = t.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:reais|real|conto|contos|pila))?(?:\s*e\s*(\d{1,2})\s*centavos?)?/i);
  if (m) {
    let s = m[1];
    if (/\.\d{3}/.test(s)) s = s.replace(/\./g, "");
    const v = Number(s.replace(",", ".")) + (m[2] ? Number(m[2]) / 100 : 0);
    if (v > 0) return { amount: Math.round(v * 100) / 100, rest: (t.slice(0, m.index) + " " + t.slice(m.index! + m[0].length)).trim() };
  }
  // por extenso: "cinquenta e cinco reais"
  const words = norm(t).split(/\s+/);
  let total = 0, cur = 0, used: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w in WORD_NUMBERS) {
      const n = WORD_NUMBERS[w];
      if (n === 1000) cur = (cur || 1) * 1000; else cur += n;
      used.push(i);
    } else if (w === "e" && used.length && used[used.length - 1] === i - 1) used.push(i);
    else if (used.length && /^(reais|real)$/.test(w)) { used.push(i); break; }
    else if (used.length) break;
  }
  total = cur;
  if (total > 0) {
    const rest = t.split(/\s+/).filter((_, i) => !used.includes(i)).join(" ");
    return { amount: total, rest };
  }
  return null;
}

const KEYWORDS: [RegExp, string[]][] = [
  [/mercad|supermerc|atacad|feira|hortifrut|sacolao|acougue|padaria|paes/, ["mercado", "alimentacao", "supermercado"]],
  [/farmac|drogaria|remedio|medic|consulta|exame|dentista/, ["saude", "farmacia"]],
  [/ifood|delivery|rappi|pizza|lanche|hamburg|restaurante|almoco|jantar|bar\b|cafe/, ["delivery", "restaurante", "alimentacao", "lazer"]],
  [/uber|99|taxi|gasolina|combustivel|posto|estacionamento|pedagio|onibus|metro/, ["transporte", "carro"]],
  [/luz|energia|agua|gas\b|internet|telefone|celular|condominio|aluguel/, ["contas", "moradia", "casa"]],
  [/pet|racao|veterinar/, ["pet"]],
  [/cinema|show|netflix|spotify|viagem|passeio/, ["lazer", "viagem"]],
  [/roupa|sapato|tenis|loja/, ["vestuario", "roupas", "compras"]],
];

export type Parsed = { amount: number; description: string; category: string; method: string; card?: string };

export async function interpret(text: string, who: string): Promise<Parsed | string> {
  const a = parseAmount(text);
  if (!a) return "Não entendi o valor. Diga, por exemplo: 50 reais no mercado.";
  let rest = a.rest;
  const n = norm(rest);
  // forma de pagamento
  const [cats, cards, history] = await Promise.all([listCategories(), listCards().catch(() => []), listExpenses()]);
  let method = "";
  let card: string | undefined;
  const cardHit = cards.find((c) => n.includes(norm(c.name)));
  if (cardHit) { method = "Cartão"; card = cardHit.name; rest = rest.replace(new RegExp(cardHit.name, "i"), " "); }
  if (/\b(no |na |com )?(cartao|credito|debito)\b/.test(n)) method = "Cartão";
  else if (/\bpix\b/.test(n)) method = "Pix";
  else if (/\bdinheiro|especie\b/.test(n)) method = "Dinheiro";
  rest = rest.replace(/\b(no|na|com|em|pelo|pela)?\s*(cart[aã]o( de cr[eé]dito| de d[eé]bito)?|cr[eé]dito|d[eé]bito|pix|dinheiro|esp[eé]cie)\b/gi, " ");
  // descrição: tira "gastei", "paguei", preposições do começo
  let desc = rest.replace(/\b(eu\s+)?(gastei|paguei|comprei|foi|foram|anota|anotar|lan[cç]a|lan[cç]ar)\b/gi, " ")
    .replace(/^\s*(no|na|nos|nas|em|com|de|do|da|o|a|um|uma)\s+/i, "")
    .replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  desc = desc.replace(/^(no|na|nos|nas|em|com|de|do|da)\s+/i, "").trim();
  if (!desc) desc = "Gasto pelo atalho";
  desc = desc[0].toUpperCase() + desc.slice(1);
  // categoria: 1) mesmo lugar no histórico, 2) nome da categoria falado, 3) palavras-chave, 4) Outros
  const key = placeKey(desc);
  const past = history.filter((e) => placeKey(e.description) === key);
  const mostCommon = (list: Expense[], f: (e: Expense) => string) => {
    const m = new Map<string, number>();
    for (const e of list) if (f(e)) m.set(f(e), (m.get(f(e)) ?? 0) + 1);
    return [...m].sort((x, y) => y[1] - x[1])[0]?.[0];
  };
  let category = mostCommon(past, (e) => e.category) && cats.includes(mostCommon(past, (e) => e.category)!) ? mostCommon(past, (e) => e.category)! : "";
  if (!category) category = cats.find((c) => norm(c) !== "outros" && norm(text).includes(norm(c))) ?? "";
  if (!category) {
    const nd = norm(text);
    for (const [re, names] of KEYWORDS) {
      if (!re.test(nd)) continue;
      const hit = names.map((x) => cats.find((c) => norm(c).includes(x))).find(Boolean);
      if (hit) { category = hit; break; }
    }
  }
  if (!category) category = cats.find((c) => norm(c) === "outros") ?? cats[cats.length - 1] ?? "Outros";
  if (!method) {
    const mine = past.filter((e) => e.paidBy === who);
    // mesmo lugar: usa a forma que essa pessoa costuma usar ali; senão, Pix
    method = mostCommon(mine, (e) => e.method) ?? "Pix";
    if (method === "Cartão" && !card) card = mostCommon(mine, (e) => e.card ?? "") ?? undefined;
  }
  if (method === "Cartão" && !card) card = cards.find((c) => c.owner === who)?.name ?? (cards.length === 1 ? cards[0].name : undefined);
  return { amount: a.amount, description: desc.slice(0, 200), category, method, card };
}

// ---------- Resumo para o widget e para a resposta da Siri ----------

export async function monthStatus(today = todayISO()) {
  const month = today.slice(0, 7);
  const [all, budget] = await Promise.all([listExpenses(), getBudget(month)]);
  const expenses = all.filter((e) => e.date.startsWith(month));
  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  const origins = new Set(expenses.map((e) => e.origin).filter(Boolean) as string[]);
  const planned = (await upcomingFixed(month, origins, today).catch(() => [])).reduce((s, u) => s + u.amount, 0);
  const remaining = budget - spent - planned;
  const daysLeft = daysInMonth(month) - Number(today.slice(8, 10)) + 1;
  const forecast = forecastMonth(all, month, today, budget, planned);
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    month, budget: r(budget), spent: r(spent), planned: r(planned), remaining: r(remaining), daysLeft,
    perDay: budget > 0 && remaining > 0 ? r(remaining / daysLeft) : null,
    pctUsed: budget > 0 ? r((spent + planned) / budget) : null,
    forecastLeftover: forecast?.leftover ?? null,
  };
}

export async function addFromShortcut(text: string, who: string) {
  const p = await interpret(text, who);
  if (typeof p === "string") return { ok: false as const, message: p };
  await addExpense({
    date: todayISO(), description: p.description, category: p.category, amount: p.amount,
    paidBy: who, method: p.method, card: p.method === "Cartão" ? p.card ?? "" : "", origin: "atalho",
  });
  const s = await monthStatus();
  const tail = s.budget > 0
    ? s.remaining >= 0 ? ` Ainda dá para gastar ${brl(s.remaining)} este mês.` : ` O orçamento do mês passou ${brl(-s.remaining)}.`
    : "";
  return {
    ok: true as const,
    expense: p,
    message: `Anotado: ${p.description}, ${brl(p.amount)}, em ${p.category}, ${p.method === "Cartão" && p.card ? p.card : p.method}.${tail}`,
  };
}

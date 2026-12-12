"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BackLink from "@/components/BackLink";
import { brl, dateBR, monthLabel, todayLocal } from "@/components/format";
import { groupBills, type Bill, type CardExpense } from "@/components/bills";
import ReminderDays from "@/components/ReminderDays";
import { describeDays, describeHours, type ReminderHours } from "@/components/reminderRules";

type Card = { row: number; id: string; name: string; owner: string; closingDay: number; dueDay: number; remindDays: number[]; remindHours: ReminderHours; notifyTurn: boolean };
type Form = { row?: number; name: string; owner: string; closingDay: string; dueDay: string; remindDays: number[]; remindHours: ReminderHours; notifyTurn: boolean };
const emptyForm: Form = { name: "", owner: "", closingDay: "", dueDay: "", remindDays: [], remindHours: { base: [], dueExtra: [] }, notifyTurn: true };

function billsFor(card: Card, expenses: CardExpense[]) {
  const bills = groupBills(expenses, card.closingDay, card.dueDay);
  const today = todayLocal();
  const openIdx = bills.findIndex((b) => b.closeDate >= today);
  return {
    past: openIdx < 0 ? bills : bills.slice(0, openIdx),
    open: openIdx >= 0 ? bills[openIdx] : null,
    future: openIdx >= 0 ? bills.slice(openIdx + 1) : [],
  };
}

export default function Fatura() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [expenses, setExpenses] = useState<CardExpense[]>([]);
  const [people, setPeople] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null); // nome do cartão
  const [form, setForm] = useState<Form | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPast, setShowPast] = useState(false);

  async function load() {
    const r = await fetch("/api/card", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setCards(j.cards);
    setExpenses(j.expenses);
    if (!j.cards.length) setForm({ ...emptyForm });
  }
  useEffect(() => {
    load();
    fetch("/api/config").then((r) => r.json()).then((c) => setPeople(c.people ?? [])).catch(() => {});
  }, []);

  // Lançamento sem cartão (ou com cartão que não existe mais) vai para o único cartão, se houver só um.
  const byCard = useMemo(() => {
    const map = new Map<string, CardExpense[]>();
    const none: CardExpense[] = [];
    const names = new Set((cards ?? []).map((c) => c.name));
    for (const e of expenses) {
      const name = e.card && names.has(e.card) ? e.card : cards?.length === 1 ? cards[0].name : null;
      if (!name) none.push(e);
      else map.set(name, [...(map.get(name) ?? []), e]);
    }
    return { map, none };
  }, [cards, expenses]);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (!form) return;
    setBusy(true);
    const r = await fetch("/api/cards", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, closingDay: Number(form.closingDay), dueDay: Number(form.dueDay) }),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setMsg(j.error);
    setMsg(null);
    setForm(null);
    load();
  }

  async function remove(c: Form) {
    if (!c.row || !confirm(`Remover o cartão "${c.name}"? Os lançamentos continuam com o nome dele.`)) return;
    setBusy(true);
    await fetch("/api/cards", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ row: c.row }) });
    setBusy(false);
    setForm(null);
    setSelected(null);
    load();
  }

  const card = cards?.find((c) => c.name === selected) ?? null;
  const view = card ? billsFor(card, byCard.map.get(card.name) ?? []) : null;

  const back = form && cards?.length
    ? <BackLink href="/fatura" label="Fatura" onClick={() => setForm(null)} />
    : card
      ? <BackLink href="/fatura" label="Todos os cartões" onClick={() => { setSelected(null); setShowPast(false); }} />
      : <BackLink href="/mais" label="Mais" />;

  return (
    <>
      {back}
      <header className="page-head">
        <h1>{form ? (form.row ? "Editar cartão" : "Novo cartão") : card ? card.name : "Fatura do cartão"}</h1>
        {card && !form && (
          <button className="chip" onClick={() => setForm({ row: card.row, name: card.name, owner: card.owner, closingDay: String(card.closingDay), dueDay: String(card.dueDay), remindDays: card.remindDays ?? [], remindHours: card.remindHours ?? { base: [], dueExtra: [] }, notifyTurn: card.notifyTurn !== false })}>
            Editar cartão
          </button>
        )}
      </header>
      {!cards && !msg && <div className="card muted">Carregando...</div>}
      {msg && <div className="card error">{msg}</div>}

      {form && (
        <form className="card form" onSubmit={save}>
          {!cards?.length && (
            <p className="muted small" style={{ margin: 0 }}>Cadastre os cartões de vocês para o app separar as faturas.</p>
          )}
          <label>Nome do cartão
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Nubank Leo, Itaú Ana" required maxLength={40} />
          </label>
          {people.length > 0 && (
            <fieldset>
              <legend>De quem é</legend>
              <div className="chips">
                {people.map((p) => (
                  <button type="button" key={p} className={form.owner === p ? "chip on" : "chip"} aria-pressed={form.owner === p}
                    onClick={() => setForm({ ...form, owner: form.owner === p ? "" : p })}>{p}</button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="row2">
            <label>Dia do fechamento
              <input type="number" inputMode="numeric" min={1} max={31} value={form.closingDay} onChange={(e) => setForm({ ...form, closingDay: e.target.value })} required />
            </label>
            <label>Dia do vencimento
              <input type="number" inputMode="numeric" min={1} max={31} value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} required />
            </label>
          </div>
          <p className="muted small" style={{ margin: 0 }}>Compras até o dia do fechamento entram na fatura daquele mês; depois disso, na próxima.</p>
          <label className="check">
            <input type="checkbox" checked={form.notifyTurn} onChange={(e) => setForm({ ...form, notifyTurn: e.target.checked })} />
            Avisar no dia em que o cartão vira (às 8h do dia seguinte ao fechamento)
          </label>
          <fieldset>
            <legend>Lembrete da fatura</legend>
            <ReminderDays days={form.remindDays} hours={form.remindHours} onChange={(d, h) => setForm({ ...form, remindDays: d, remindHours: h })} />
          </fieldset>
          <button className="primary" disabled={busy}>{busy ? "Salvando..." : "Salvar cartão"}</button>
          {form.row && <button type="button" className="danger" disabled={busy} onClick={() => remove(form)}>Remover cartão</button>}
        </form>
      )}

      {!form && cards && !card && (
        <>
          {cards.map((c) => {
            const v = billsFor(c, byCard.map.get(c.name) ?? []);
            return (
              <button key={c.row} className="card card-sum" onClick={() => setSelected(c.name)}>
                <div className="card-sum-head">
                  <span className="card-name">▭ {c.name}</span>
                  {c.owner && <span className="muted small">{c.owner}</span>}
                </div>
                <div className="tile-number">{brl(v.open?.total ?? 0)}</div>
                <div className="muted small">
                  Fatura aberta · fecha dia {c.closingDay} · vence dia {c.dueDay}
                  {c.remindDays?.length > 0 && ` · avisa ${describeDays(c.remindDays)} ${describeHours(c.remindHours)}`.trimEnd()}
                  {v.future.length > 0 && ` · próximas: ${brl(v.future.reduce((a, b) => a + b.total, 0))}`}
                </div>
                <span className="edit-hint" aria-hidden>›</span>
              </button>
            );
          })}
          {byCard.none.length > 0 && (
            <section className="card">
              <h2>Sem cartão definido ({byCard.none.length})</h2>
              <p className="muted small" style={{ marginTop: 0 }}>Toque num lançamento e escolha o cartão para ele entrar na fatura certa.</p>
              <ItemList items={byCard.none} />
            </section>
          )}
          <button className="primary" style={{ width: "100%" }} onClick={() => setForm({ ...emptyForm })}>+ Adicionar cartão</button>
        </>
      )}

      {!form && card && view && (
        <>
          {view.open ? <BillCard bill={view.open} highlight /> : <div className="card muted">Nenhuma compra na fatura aberta.</div>}
          {view.future.length > 0 && (
            <section className="card">
              <h2>Próximas faturas (parcelas já lançadas)</h2>
              <ul className="list">
                {view.future.map((b) => (
                  <li key={b.closeMonth}>
                    <div className="list-main">
                      <div>{label(b)}</div>
                      <div className="muted small">{b.items.length} {b.items.length === 1 ? "item" : "itens"}{b.dueDate && ` · vence ${dateBR(b.dueDate)}`}</div>
                    </div>
                    <div className="num">{brl(b.total)}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {view.past.length > 0 && (
            <section className="card">
              <button className="link" onClick={() => setShowPast(!showPast)}>
                {showPast ? "Esconder" : "Ver"} faturas anteriores ({view.past.length})
              </button>
              {showPast && [...view.past].reverse().map((b) => <BillCard key={b.closeMonth} bill={b} />)}
            </section>
          )}
        </>
      )}
    </>
  );
}

const label = (b: Bill) => `Fatura de ${monthLabel(b.dueDate ? b.dueDate.slice(0, 7) : b.closeMonth).toLowerCase()}`;

function ItemList({ items }: { items: CardExpense[] }) {
  return (
    <ul className="list" style={{ marginTop: 8 }}>
      {items.map((i) => (
        <li key={i.row}>
          <Link href={`/lancar?row=${i.row}`} className="list-link">
            <div className="list-main">
              <div>{i.description}</div>
              <div className="muted small">{dateBR(i.date)} · {i.category}{i.paidBy && ` · ${i.paidBy}`}</div>
            </div>
            <div className="num">{brl(i.amount)}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BillCard({ bill, highlight = false }: { bill: Bill; highlight?: boolean }) {
  const byPerson = new Map<string, number>();
  for (const i of bill.items) byPerson.set(i.paidBy || "Sem nome", (byPerson.get(i.paidBy || "Sem nome") ?? 0) + i.amount);
  return (
    <section className={highlight ? "card hero" : "bill-past"}>
      <div className="hero-label">{highlight ? `${label(bill)} · aberta` : label(bill)}</div>
      <div className={highlight ? "hero-number" : "tile-number"}>{brl(bill.total)}</div>
      <div className="muted small">
        Fecha {dateBR(bill.closeDate)}{bill.dueDate && ` · vence ${dateBR(bill.dueDate)}`}
        {byPerson.size > 1 && ` · ${[...byPerson].map(([p, v]) => `${p} ${brl(v)}`).join(" · ")}`}
      </div>
      <ItemList items={bill.items} />
    </section>
  );
}

"use client";
import { useEffect, useMemo, useState } from "react";
import BackLink from "@/components/BackLink";
import Link from "next/link";
import { brl, dateBR, monthLabel, todayLocal } from "@/components/format";
import { groupBills, type Bill, type CardExpense } from "@/components/bills";

export default function Fatura() {
  const [data, setData] = useState<{ closingDay: number | null; dueDay: number | null; expenses: CardExpense[] } | null>(null);
  const [closing, setClosing] = useState("");
  const [due, setDue] = useState("");
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);

  async function load() {
    const r = await fetch("/api/card", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setData(j);
    setClosing(j.closingDay ? String(j.closingDay) : "");
    setDue(j.dueDay ? String(j.dueDay) : "");
    if (!j.closingDay) setEditing(true);
  }
  useEffect(() => { load(); }, []);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const r = await fetch("/api/card", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ closingDay: Number(closing), dueDay: Number(due) }),
    });
    if (!r.ok) return setMsg((await r.json()).error);
    setEditing(false);
    load();
  }

  const view = useMemo(() => {
    if (!data?.closingDay) return null;
    const bills = groupBills(data.expenses, data.closingDay, data.dueDay);
    const today = todayLocal();
    const openIdx = bills.findIndex((b) => b.closeDate >= today);
    return {
      past: openIdx < 0 ? bills : bills.slice(0, openIdx),
      open: openIdx >= 0 ? bills[openIdx] : null,
      future: openIdx >= 0 ? bills.slice(openIdx + 1) : [],
    };
  }, [data]);

  return (
    <>
      {editing && data?.closingDay
        ? <BackLink href="/fatura" label="Fatura" onClick={() => setEditing(false)} />
        : <BackLink href="/mais" label="Mais" />}
      <header className="page-head">
        <h1>Fatura do cartão</h1>
        {data?.closingDay && !editing && <button className="chip" onClick={() => setEditing(true)}>Ajustar datas</button>}
      </header>
      {!data && !msg && <div className="card muted">Carregando...</div>}
      {msg && <div className="card error">{msg}</div>}

      {editing && (
        <form className="card form" onSubmit={save}>
          <p className="muted small" style={{ margin: 0 }}>
            Compras feitas até o dia do fechamento entram na fatura daquele mês. Depois disso, vão para a próxima.
          </p>
          <div className="row2">
            <label>Dia do fechamento
              <input type="number" inputMode="numeric" min={1} max={31} value={closing} onChange={(e) => setClosing(e.target.value)} required />
            </label>
            <label>Dia do vencimento
              <input type="number" inputMode="numeric" min={1} max={31} value={due} onChange={(e) => setDue(e.target.value)} required />
            </label>
          </div>
          <button className="primary">Salvar</button>
        </form>
      )}

      {view && !editing && (
        <>
          {view.open ? <BillCard bill={view.open} highlight /> : (
            <div className="card muted">Nenhuma compra no cartão na fatura atual.</div>
          )}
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

const label = (b: Bill) => {
  const m = monthLabel(b.dueDate ? b.dueDate.slice(0, 7) : b.closeMonth);
  return `Fatura de ${m.toLowerCase()}`;
};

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
      <ul className="list" style={{ marginTop: 8 }}>
        {bill.items.map((i) => (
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
    </section>
  );
}

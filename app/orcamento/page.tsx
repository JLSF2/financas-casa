"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import MonthPicker from "@/components/MonthPicker";
import { brl, monthLabel, todayLocal } from "@/components/format";
import MoneyInput, { toCents } from "@/components/MoneyInput";

type Budget = { month: string; amount: number };

function OrcamentoInner() {
  const params = useSearchParams();
  const [month, setMonth] = useState(() => params.get("month") ?? todayLocal().slice(0, 7));
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [cents, setCents] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/budget", { cache: "no-store" });
    const json = await res.json();
    if (res.ok) setBudgets(json.budgets);
  }
  useEffect(() => {
    load();
    fetch("/api/config").then((r) => r.json()).then((c) => setSheetUrl(c.sheetUrl)).catch(() => {});
  }, []);
  useEffect(() => {
    const b = budgets.find((x) => x.month === month);
    setCents(b && b.amount ? toCents(b.amount) : 0);
  }, [month, budgets]);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const amount = cents / 100;
    const res = await fetch("/api/budget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, amount }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Orçamento de ${monthLabel(month)}: ${brl(amount)}` : json.error);
    load();
  }

  const [limits, setLimits] = useState<Record<string, number>>({});
  const [cats, setCats] = useState<string[]>([]);
  const [limitMsg, setLimitMsg] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/limits").then((r) => r.json()).then((j) => setLimits(j.limits ?? {})).catch(() => {});
    fetch("/api/config").then((r) => r.json()).then((c) => setCats(c.categories ?? [])).catch(() => {});
  }, []);
  async function saveLimit(category: string, cents: number) {
    setLimits((l) => ({ ...l, [category]: cents / 100 }));
    const res = await fetch("/api/limits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category, amount: cents / 100 }),
    });
    setLimitMsg(res.ok ? `Limite de ${category} salvo` : "Erro ao salvar limite");
  }
  const limitTotal = Object.values(limits).reduce((a, b) => a + b, 0);

  const prev = budgets.filter((b) => b.month < month && b.amount > 0).at(-1);

  return (
    <>
      <header className="page-head">
        <h1>Orçamento</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>
      <form className="card form" onSubmit={save}>
        <label>
          Quanto a casa pode gastar em {monthLabel(month)}?
          <MoneyInput className="big" cents={cents} onChange={setCents} />
        </label>
        {prev && !cents && (
          <button type="button" className="link" onClick={() => setCents(toCents(prev.amount))}>
            Usar o mesmo de {monthLabel(prev.month)} ({brl(prev.amount)})
          </button>
        )}
        <button className="primary">Salvar orçamento</button>
        {msg && <div className="ok" role="status">{msg}</div>}
      </form>
      <section className="card">
        <h2>Limite por categoria</h2>
        <p className="muted small">
          Vale para todos os meses. O Painel avisa quando uma categoria passa de 80% do limite.
          Deixe em branco para não ter limite.
        </p>
        {cats.map((c) => (
          <LimitRow key={c} category={c} value={limits[c] ?? 0} onSave={saveLimit} />
        ))}
        {limitTotal > 0 && (
          <p className="small muted">Soma dos limites: {brl(limitTotal)}</p>
        )}
        {limitMsg && <div className="ok small" role="status">{limitMsg}</div>}
      </section>

      <section className="card">
        <h2>Orçamentos definidos</h2>
        <ul className="list">
          {budgets.filter((b) => b.amount > 0).map((b) => (
            <li key={b.month}>
              <div className="list-main">{monthLabel(b.month)}</div>
              <div className="num">{brl(b.amount)}</div>
            </li>
          ))}
        </ul>
        {sheetUrl && <p className="small"><a href={sheetUrl} target="_blank" rel="noreferrer">Abrir a planilha no Google Sheets</a></p>}
      </section>
    </>
  );
}

function LimitRow({ category, value, onSave }: { category: string; value: number; onSave: (c: string, cents: number) => void }) {
  const [cents, setCents] = useState(toCents(value));
  useEffect(() => setCents(toCents(value)), [value]);
  return (
    <div className="limit-row">
      <span>{category}</span>
      <MoneyInput cents={cents} onChange={setCents} aria-label={`Limite de ${category}`}
        onBlur={() => cents !== toCents(value) && onSave(category, cents)} />
    </div>
  );
}

export default function Orcamento() {
  return <Suspense><OrcamentoInner /></Suspense>;
}

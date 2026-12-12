"use client";
import { Suspense, useEffect, useState } from "react";
import BackLink from "@/components/BackLink";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import MonthPicker from "@/components/MonthPicker";
import { brl, monthLabel, shiftMonth, todayLocal } from "@/components/format";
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
    setMsg(res.ok ? `Orçamento de ${monthLabel(month).toLowerCase()}: ${brl(amount)}` : json.error);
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
  const available = cats.filter((c) => !(c in limits));
  const [newCat, setNewCat] = useState("");
  const [newCents, setNewCents] = useState(0);
  useEffect(() => {
    if (!available.includes(newCat)) setNewCat(available[0] ?? "");
  }, [available.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addLimit(ev: React.FormEvent) {
    ev.preventDefault();
    if (!newCat || !newCents) return;
    await saveLimit(newCat, newCents);
    setNewCents(0);
  }
  async function removeLimit(category: string) {
    if (!confirm(`Remover o limite de ${category}?`)) return;
    setLimits((l) => {
      const n = { ...l };
      delete n[category];
      return n;
    });
    const res = await fetch("/api/limits", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category }),
    });
    setLimitMsg(res.ok ? `Limite de ${category} removido` : "Erro ao remover limite");
  }

  const prev = budgets.filter((b) => b.month < month && b.amount > 0).at(-1);
  const thisMonth = todayLocal().slice(0, 7);
  const nextMonth = shiftMonth(thisMonth, 1);

  // Planejamento: o que já está comprometido no mês escolhido (fixos, parcelas, lançamentos com data marcada).
  const [plan, setPlan] = useState<{ month: string; fixed: number; installments: number; other: number; total: number } | null>(null);
  useEffect(() => {
    setPlan(null);
    if (month < thisMonth) return;
    let alive = true;
    fetch(`/api/plan?month=${month}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => alive && setPlan(j)).catch(() => {});
    return () => { alive = false; };
  }, [month, thisMonth]);

  return (
    <>
      <BackLink href="/mais" label="Mais" />
      <header className="page-head">
        <h1>Orçamento</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>
      <form className="card form" onSubmit={save}>
        <label>
          Quanto a casa pode gastar em {monthLabel(month).toLowerCase()}?
          <MoneyInput className="big" cents={cents} onChange={setCents} />
        </label>
        {prev && !cents && (
          <button type="button" className="link" onClick={() => setCents(toCents(prev.amount))}>
            Usar o mesmo de {monthLabel(prev.month).toLowerCase()} ({brl(prev.amount)})
          </button>
        )}
        {plan && plan.month === month && plan.total > 0 && (
          <div className="plan small">
            <div>
              Já comprometido: <strong>{brl(plan.total)}</strong>
              <span className="muted">
                {" "}({[plan.fixed > 0 && `fixos ${brl(plan.fixed)}`, plan.installments > 0 && `parcelas ${brl(plan.installments)}`,
                  plan.other > 0 && `${month === thisMonth ? "já gasto" : "outros lançados"} ${brl(plan.other)}`].filter(Boolean).join(" · ")})
              </span>
            </div>
            {cents > 0 && (
              <div className={cents / 100 - plan.total < 0 ? "neg" : ""}>
                {cents / 100 - plan.total >= 0
                  ? <>Sobram {brl(cents / 100 - plan.total)} para o resto do mês</>
                  : <>O orçamento não cobre o comprometido: faltam {brl(plan.total - cents / 100)}</>}
              </div>
            )}
          </div>
        )}
        <button className="primary">Salvar orçamento</button>
        {msg && <div className="ok" role="status">{msg}</div>}
        {month === thisMonth && (
          <button type="button" className="link" onClick={() => { setMonth(nextMonth); setMsg(null); }}>
            Planejar {monthLabel(nextMonth).toLowerCase()} →
          </button>
        )}
      </form>
      <section className="card">
        <h2>Limite por categoria</h2>
        <p className="muted small">
          Vale para todos os meses (inclusive os próximos). O Painel avisa quando uma categoria passa de 80% do limite.
        </p>
        {Object.keys(limits).length === 0 && <p className="muted">Nenhum limite ainda.</p>}
        {Object.entries(limits).sort((x, y) => x[0].localeCompare(y[0], "pt-BR")).map(([c, v]) => (
          <LimitRow key={c} category={c} value={v} onSave={saveLimit} onRemove={removeLimit} />
        ))}
        {limitTotal > 0 && <p className="small muted">Soma dos limites: {brl(limitTotal)}</p>}

        {available.length > 0 && (
          <form className="add-limit" onSubmit={addLimit}>
            <div className="add-limit-title">Adicionar limite</div>
            <select value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="Categoria">
              {available.map((c) => <option key={c}>{c}</option>)}
            </select>
            <MoneyInput cents={newCents} onChange={setNewCents} aria-label="Valor do limite" />
            <button className="primary" disabled={!newCents}>Adicionar</button>
          </form>
        )}
        <p className="small"><Link href="/categorias">Criar ou editar categorias</Link></p>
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

function LimitRow({ category, value, onSave, onRemove }: {
  category: string; value: number;
  onSave: (c: string, cents: number) => void; onRemove: (c: string) => void;
}) {
  const [cents, setCents] = useState(toCents(value));
  useEffect(() => setCents(toCents(value)), [value]);
  return (
    <div className="limit-row">
      <span>{category}</span>
      <MoneyInput cents={cents} onChange={setCents} aria-label={`Limite de ${category}`}
        onBlur={() => cents && cents !== toCents(value) && onSave(category, cents)} />
      <button type="button" className="icon-btn" aria-label={`Remover limite de ${category}`} onClick={() => onRemove(category)}>×</button>
    </div>
  );
}

export default function Orcamento() {
  return <Suspense><OrcamentoInner /></Suspense>;
}

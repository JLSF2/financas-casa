"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import MonthPicker from "@/components/MonthPicker";
import { BudgetMeter, CategoryBars, DailyColumns } from "@/components/Charts";
import WhoPaid from "@/components/WhoPaid";
import { brl, dateBR, todayLocal } from "@/components/format";

type Expense = {
  row: number; date: string; description: string; category: string;
  amount: number; paidBy: string; method: string;
};

export default function Dashboard() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [data, setData] = useState<{ budget: number; expenses: Expense[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [peopleList, setPeopleList] = useState<string[]>([]);

  useEffect(() => {
    const cached = localStorage.getItem("casa-financas:config");
    if (cached) setPeopleList(JSON.parse(cached).people ?? []);
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c) => {
        localStorage.setItem("casa-financas:config", JSON.stringify(c));
        setPeopleList(c.people ?? []);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/expenses?month=${month}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [month]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const spent = data.expenses.reduce((s, e) => s + e.amount, 0);
    const byCat = new Map<string, number>();
    const byPerson = new Map<string, { value: number; count: number }>(
      peopleList.map((p) => [p, { value: 0, count: 0 }]),
    );
    const [y, m] = month.split("-").map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const daily = Array(days).fill(0) as number[];
    for (const e of data.expenses) {
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
      const who = e.paidBy || "Sem nome";
      const cur = byPerson.get(who) ?? { value: 0, count: 0 };
      byPerson.set(who, { value: cur.value + e.amount, count: cur.count + 1 });
      daily[Number(e.date.slice(8, 10)) - 1] += e.amount;
    }
    const today = todayLocal();
    const thisMonth = today.startsWith(month);
    const daysLeft = thisMonth ? days - Number(today.slice(8, 10)) + 1 : 0;
    const remaining = data.budget - spent;
    return {
      spent,
      remaining,
      perDay: thisMonth && daysLeft > 0 && remaining > 0 ? remaining / daysLeft : null,
      daysLeft,
      cats: [...byCat].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
      people: [...byPerson].map(([name, v]) => ({ name, ...v })),
      daily,
    };
  }, [data, month, peopleList]);

  async function remove(e: Expense) {
    if (!confirm(`Apagar "${e.description}" de ${brl(e.amount)}?`)) return;
    const res = await fetch("/api/expenses", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ row: e.row, date: e.date, amount: e.amount }),
    });
    const json = await res.json();
    if (!res.ok) alert(json.error);
    load();
  }

  return (
    <>
      <header className="page-head">
        <h1>Finanças da Casa</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>

      {error && <div className="card error">{error} <button onClick={load}>Tentar de novo</button></div>}
      {!data && !error && <div className="card muted">Carregando...</div>}

      {data && stats && (
        <>
          <section className="card hero">
            {data.budget > 0 ? (
              <>
                <div className="hero-label">{stats.remaining >= 0 ? "Ainda pode gastar" : "Passou do orçamento em"}</div>
                <div className={`hero-number ${stats.remaining < 0 ? "neg" : ""}`}>{brl(Math.abs(stats.remaining))}</div>
                <div className="muted">Gasto {brl(stats.spent)} de {brl(data.budget)}</div>
                <BudgetMeter spent={stats.spent} budget={data.budget} />
                {stats.perDay !== null && (
                  <div className="hint">
                    Dá para gastar <strong>{brl(stats.perDay)}</strong> por dia nos {stats.daysLeft} dias que faltam.
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="hero-label">Gasto no mês</div>
                <div className="hero-number">{brl(stats.spent)}</div>
                <div className="hint">
                  Nenhum orçamento definido para este mês. <Link href={`/orcamento?month=${month}`}>Definir orçamento</Link>
                </div>
              </>
            )}
          </section>

          <WhoPaid people={stats.people} />

          <div className="grid">
            <section className="card">
              <h2>Por categoria</h2>
              {stats.cats.length ? <CategoryBars data={stats.cats} /> : <p className="muted">Sem gastos neste mês.</p>}
            </section>
            <section className="card">
              <h2>Gasto por dia</h2>
              <DailyColumns values={stats.daily} month={month} />
            </section>
          </div>

          <section className="card">
            <h2>Lançamentos ({data.expenses.length})</h2>
            {data.expenses.length === 0 && (
              <p className="muted">Nada lançado ainda. <Link href="/lancar">Lançar um gasto</Link></p>
            )}
            <ul className="list">
              {data.expenses.map((e) => (
                <li key={e.row}>
                  <div className="list-main">
                    <div>{e.description}</div>
                    <div className="muted small">
                      {dateBR(e.date)} · {e.category}{e.paidBy && ` · ${e.paidBy}`}{e.method && ` · ${e.method}`}
                    </div>
                  </div>
                  <div className="num">{brl(e.amount)}</div>
                  <button className="icon-btn" aria-label={`Apagar ${e.description}`} onClick={() => remove(e)}>×</button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

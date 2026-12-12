"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import MonthPicker from "@/components/MonthPicker";
import { BudgetMeter, CategoryBars, DailyColumns } from "@/components/Charts";
import WhoPaid from "@/components/WhoPaid";
import Delta from "@/components/Delta";
import { brl, brl0, dateBR, todayLocal } from "@/components/format";

type Expense = {
  row: number; date: string; description: string; category: string;
  amount: number; paidBy: string; method: string; receipt?: string; card?: string;
};

type Anomaly = { category: string; spent: number; avg: number; pct: number; months: number };
type Upcoming = {
  id: string; description: string; category: string; amount: number; date: string;
  paidBy: string; method: string; card: string; overdue: boolean;
};

export default function Dashboard() {
  const [month, setMonth] = useState(() => todayLocal().slice(0, 7));
  const [data, setData] = useState<{ budget: number; expenses: Expense[]; limits?: Record<string, number>; upcoming?: Upcoming[]; anomalies?: Anomaly[]; forecast?: { projected: number; leftover: number; dailyRate: number; basis: string } | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [peopleList, setPeopleList] = useState<string[]>([]);
  const [summary, setSummary] = useState<{ week: number; prevWeek: number; topCategory: { name: string; value: number } | null } | null>(null);
  useEffect(() => {
    fetch("/api/summary", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setSummary).catch(() => {});
  }, []);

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

  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    setError(null);
    try {
      const res = await fetch(`/api/expenses?month=${month}`, { cache: "no-store" });
      const json = await res.json();
      if (id !== reqId.current) return; // resposta antiga: outro mês já foi pedido
      if (!res.ok) throw new Error(json.error);
      setData(json);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [month]);

  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("month");
    if (m && /^\d{4}-\d{2}$/.test(m)) setMonth(m);
  }, []);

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
    const upcoming = data.upcoming ?? [];
    const planned = upcoming.reduce((s, u) => s + u.amount, 0);
    // Fixos a vencer já saem do que sobra, para o orçamento refletir o compromisso do mês.
    const remaining = data.budget - spent - planned;
    return {
      spent,
      planned,
      upcoming,
      remaining,
      perDay: thisMonth && daysLeft > 0 && remaining > 0 ? remaining / daysLeft : null,
      daysLeft,
      alerts: Object.entries(data.limits ?? {})
        .map(([c, lim]) => ({ c, lim, spent: byCat.get(c) ?? 0 }))
        .filter((a) => a.spent / a.lim >= 0.8)
        .sort((a, b) => b.spent / b.lim - a.spent / a.lim),
      // Fora do padrão: no máximo 3, sem repetir categoria que já está no alerta de limite.
      anomalies: (data.anomalies ?? []).filter((a) => !Object.entries(data.limits ?? {}).some(([c, lim]) => c === a.category && (byCat.get(c) ?? 0) / lim >= 0.8)).slice(0, 3),
      cats: [...byCat].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
      people: [...byPerson].map(([name, v]) => ({ name, ...v })),
      daily,
    };
  }, [data, month, peopleList]);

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
                <div className="hero-label">{stats.remaining >= 0 ? "Ainda pode gastar" : stats.spent <= data.budget ? "Com os fixos a vencer, passa do orçamento em" : "Passou do orçamento em"}</div>
                <div className={`hero-number ${stats.remaining < 0 ? "neg" : ""}`}>{brl(Math.abs(stats.remaining))}</div>
                <div className="muted">Gasto {brl(stats.spent)} de {brl(data.budget)}</div>
                {stats.planned > 0 && (
                  <div className="muted small">Já descontados {brl(stats.planned)} de gastos fixos a vencer</div>
                )}
                <BudgetMeter spent={stats.spent} budget={data.budget} />
                {data.forecast && (
                  <div className={`forecast ${data.forecast.leftover < 0 ? "neg" : ""}`}
                    title={`Gastos do dia a dia em ${brl(data.forecast.dailyRate)}/dia, mais fixos e parcelas do mês. Previsão de gasto total: ${brl(data.forecast.projected)}.`}>
                    {data.forecast.leftover >= 0
                      ? <>No ritmo atual, sobram <strong>~{brl0(data.forecast.leftover)}</strong> no fim do mês</>
                      : <>No ritmo atual, faltam <strong>~{brl0(-data.forecast.leftover)}</strong> no fim do mês</>}
                    {data.forecast.basis !== "ritmo" && <span className="muted"> (estimativa inicial, usa a média dos meses anteriores)</span>}
                  </div>
                )}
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
                {stats.planned > 0 && <div className="muted small">Mais {brl(stats.planned)} de gastos fixos a vencer</div>}
                <div className="hint">
                  Nenhum orçamento definido para este mês. <Link href={`/orcamento?month=${month}`}>Definir orçamento</Link>
                </div>
              </>
            )}
          </section>

          {(stats.alerts.length > 0 || stats.anomalies.length > 0) && (
            <section className="card alerts" role="status">
              <h2>{stats.anomalies.length === 0 ? "Atenção aos limites" : stats.alerts.length === 0 ? "Fora do padrão" : "Atenção"}</h2>
              <ul>
                {stats.alerts.map((a) => {
                  const over = a.spent > a.lim;
                  return (
                    <li key={a.c}>
                      <span className={`st ${over ? "critical" : "warning"}`}>{over ? "✕" : "!"}</span>{" "}
                      <strong>{a.c}</strong>: {brl(a.spent)} de {brl(a.lim)} ({Math.round((a.spent / a.lim) * 100)}%)
                      {over ? ` · passou ${brl(a.spent - a.lim)}` : ` · restam ${brl(a.lim - a.spent)}`}
                    </li>
                  );
                })}
                {stats.anomalies.map((a) => (
                  <li key={`anom-${a.category}`}>
                    <span className="st warning" aria-hidden>↑</span>{" "}
                    <strong>{a.category}</strong>: {Math.round(a.pct * 100)}% acima da média{" "}
                    <span className="muted small">({brl(a.spent)} vs {brl(a.avg)} {a.months === 1 ? "no mês passado" : `por mês nos últimos ${a.months} meses`})</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {summary && month === todayLocal().slice(0, 7) && (
            <section className="card week">
              <div>
                <div className="muted small">Últimos 7 dias</div>
                <div className="tile-number">{brl(summary.week)}</div>
              </div>
              <div className="week-side">
                {summary.prevWeek > 0 && (
                  <div><Delta cur={summary.week} prev={summary.prevWeek} /> <span className="muted small">vs 7 dias antes</span></div>
                )}
                {summary.topCategory && (
                  <div className="muted small">Mais gasto: {summary.topCategory.name} ({brl(summary.topCategory.value)})</div>
                )}
              </div>
            </section>
          )}

          <WhoPaid people={stats.people} />

          <div className="grid">
            <section className="card">
              <h2>Por categoria</h2>
              {stats.cats.length ? <CategoryBars data={stats.cats} limits={data.limits} /> : <p className="muted">Sem gastos neste mês.</p>}
            </section>
            <section className="card">
              <h2>Gasto por dia</h2>
              <DailyColumns values={stats.daily} month={month} />
            </section>
          </div>

          {stats.upcoming.length > 0 && (
            <section className="card">
              <h2>Fixos a vencer <span className="muted small">· {brl(stats.planned)}</span></h2>
              <ul className="list">
                {stats.upcoming.map((u) => (
                  <li key={u.id}>
                    <Link href="/fixos" className="list-link" aria-label={`Ver gasto fixo ${u.description}`}>
                      <div className="list-main">
                        <div>{u.description} <span className="tag-planned">{u.overdue ? "pendente" : "previsto"}</span></div>
                        <div className="muted small">
                          {u.overdue ? "Vence" : "Vence em"} {dateBR(u.date)} · {u.category}{u.paidBy && ` · ${u.paidBy}`}{u.method && ` · ${u.card || u.method}`}
                        </div>
                      </div>
                      <div className="num muted">{brl(u.amount)}</div>
                      <span className="edit-hint" aria-hidden>›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="card">
            <h2>Lançamentos ({data.expenses.length}) <span className="muted small">· toque para editar</span></h2>
            {data.expenses.length === 0 && (
              <p className="muted">Nada lançado ainda. <Link href="/lancar">Lançar um gasto</Link></p>
            )}
            <ul className="list">
              {data.expenses.map((e) => (
                <li key={e.row}>
                  <Link href={`/lancar?row=${e.row}`} className="list-link" aria-label={`Editar ${e.description}`}>
                    <div className="list-main">
                      <div>{e.description}</div>
                      <div className="muted small">
                        {dateBR(e.date)} · {e.category}{e.paidBy && ` · ${e.paidBy}`}{e.method && ` · ${e.card || e.method}`}
                      </div>
                    </div>
                    {e.receipt && <span className="muted" title="Tem comprovante" aria-label="Tem comprovante">📎</span>}
                    <div className="num">{brl(e.amount)}</div>
                    <span className="edit-hint" aria-hidden>›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}

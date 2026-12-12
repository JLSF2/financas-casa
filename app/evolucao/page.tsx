"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MonthlyChart from "@/components/MonthlyChart";
import Delta from "@/components/Delta";
import { brl, brl0, monthLabel, monthShort, shiftMonth, todayLocal } from "@/components/format";

type Row = { month: string; total: number; count: number; budget: number; byCategory: Record<string, number> };
const PRESETS = [3, 6, 12];
type Place = { name: string; total: number; count: number; category: string };

export default function Evolucao() {
  const now = todayLocal().slice(0, 7);
  const [to, setTo] = useState(now);
  const [from, setFrom] = useState(shiftMonth(now, -5));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeSort, setPlaceSort] = useState<"total" | "count">("total");
  const [allPlaces, setAllPlaces] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqId = useRef(0);
  const load = useCallback(async () => {
    const id = ++reqId.current;
    setError(null);
    setRows(null);
    try {
      const res = await fetch(`/api/history?from=${from}&to=${to}`, { cache: "no-store" });
      const json = await res.json();
      if (id !== reqId.current) return; // resposta antiga: outro mês já foi pedido
      if (!res.ok) throw new Error(json.error);
      setRows(json.months);
      setPlaces(json.places ?? []);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const s = useMemo(() => {
    if (!rows || !rows.length) return null;
    const total = rows.reduce((a, r) => a + r.total, 0);
    const withData = rows.filter((r) => r.total > 0);
    const avg = withData.length ? total / withData.length : 0;
    const first = withData[0];
    const last = withData[withData.length - 1];
    const peak = withData.reduce<Row | null>((p, r) => (!p || r.total > p.total ? r : p), null);
    const cats = new Map<string, number>();
    for (const r of rows) for (const [c, v] of Object.entries(r.byCategory)) cats.set(c, (cats.get(c) ?? 0) + v);
    const catRows = [...cats.keys()]
      .map((c) => ({
        name: c,
        total: cats.get(c)!,
        first: first?.byCategory[c] ?? 0,
        last: last?.byCategory[c] ?? 0,
      }))
      .sort((a, b) => b.total - a.total);
    return { total, avg, first, last, peak, catRows, months: withData.length };
  }, [rows]);

  const activePreset = PRESETS.find((p) => to === now && from === shiftMonth(now, -(p - 1)));

  return (
    <>
      <header className="page-head"><h1>Evolução dos gastos</h1></header>

      <section className="card period">
        <div className="chips">
          {PRESETS.map((p) => (
            <button key={p} className={activePreset === p ? "chip on" : "chip"} aria-pressed={activePreset === p}
              onClick={() => { setTo(now); setFrom(shiftMonth(now, -(p - 1))); }}>
              {p} meses
            </button>
          ))}
        </div>
        <div className="row2">
          <label>De<input type="month" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label>Até<input type="month" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
        </div>
      </section>

      {error && <div className="card error">{error} <button onClick={load}>Tentar de novo</button></div>}
      {!rows && !error && <div className="card muted">Carregando...</div>}

      {rows && s && (
        <>
          <section className="tiles">
            <div className="card tile">
              <div className="muted">Total no período</div>
              <div className="tile-number">{brl(s.total)}</div>
            </div>
            <div className="card tile">
              <div className="muted">Média por mês</div>
              <div className="tile-number">{brl(s.avg)}</div>
            </div>
            <div className="card tile">
              <div className="muted">
                {s.first && s.last && s.first !== s.last
                  ? `${monthShort(s.first.month)} → ${monthShort(s.last.month)}`
                  : "Variação no período"}
              </div>
              <div className="tile-number">
                {s.first && s.last && s.first !== s.last ? <Delta cur={s.last.total} prev={s.first.total} /> : "–"}
              </div>
            </div>
            <div className="card tile">
              <div className="muted">Mês mais caro</div>
              <div className="tile-number">{s.peak ? brl(s.peak.total) : "–"}</div>
              {s.peak && <div className="muted small">{monthLabel(s.peak.month)}</div>}
            </div>
          </section>

          <section className="card">
            <h2>Gasto por mês</h2>
            <MonthlyChart data={rows} />
          </section>

          <section className="card">
            <h2>Mês a mês</h2>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Mês</th><th className="r">Gasto</th><th className="r">vs anterior</th><th className="r">% orçam.</th></tr>
                </thead>
                <tbody>
                  {[...rows].reverse().map((r) => {
                    const i = rows.indexOf(r);
                    const prev = i > 0 ? rows[i - 1] : null;
                    return (
                      <tr key={r.month}>
                        <td>{monthShort(r.month)}</td>
                        <td className="r num">{brl0(r.total)}</td>
                        <td className="r num">{prev ? <Delta cur={r.total} prev={prev.total} /> : <span className="muted">–</span>}</td>
                        <td className="r num">
                          {r.budget > 0 ? (
                            <span className={r.total > r.budget ? "over" : ""}>
                              {Math.round((r.total / r.budget) * 100)}%{r.total > r.budget ? " ✕" : ""}
                            </span>
                          ) : <span className="muted">–</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {s.catRows.length > 0 && (
            <section className="card">
              <h2>
                Por categoria
                {s.first && s.last && s.first !== s.last && (
                  <span className="muted small"> · {monthShort(s.first.month)} vs {monthShort(s.last.month)}</span>
                )}
              </h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Categoria</th>
                      <th className="r">Total</th>
                      <th className="r">Variação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.catRows.map((c) => (
                      <tr key={c.name}>
                        <td>{c.name}</td>
                        <td className="r num">
                          {brl0(c.total)}
                          <div className="muted small">média {brl0(c.total / Math.max(s.months, 1))}</div>
                        </td>
                        <td className="r num">
                          {s.first && s.last && s.first !== s.last ? <Delta cur={c.last} prev={c.first} /> : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted small">
                A variação compara o primeiro e o último mês com gastos no período. ▲ subiu, ▼ caiu.
              </p>
            </section>
          )}
          {places.length > 0 && (() => {
            const sorted = [...places].sort((a, b) => (placeSort === "total" ? b.total - a.total : b.count - a.count || b.total - a.total));
            const shown = allPlaces ? sorted.slice(0, 15) : sorted.slice(0, 5);
            const max = placeSort === "total" ? sorted[0].total : sorted[0].count;
            return (
              <section className="card">
                <div className="row-between">
                  <h2>Onde mais gastam</h2>
                  <div className="chips" role="group" aria-label="Ordenar por">
                    <button type="button" className={placeSort === "total" ? "chip on" : "chip"} aria-pressed={placeSort === "total"} onClick={() => setPlaceSort("total")}>Valor</button>
                    <button type="button" className={placeSort === "count" ? "chip on" : "chip"} aria-pressed={placeSort === "count"} onClick={() => setPlaceSort("count")}>Vezes</button>
                  </div>
                </div>
                <ol className="places">
                  {shown.map((p) => {
                    const v = placeSort === "total" ? p.total : p.count;
                    return (
                      <li key={p.name}>
                        <div className="place-line">
                          <span className="place-name">{p.name}</span>
                          <span className="num">{placeSort === "total" ? brl0(p.total) : `${p.count}x`}</span>
                        </div>
                        <div className="place-bar" aria-hidden><span style={{ width: `${Math.max(3, (v / max) * 100)}%` }} /></div>
                        <div className="muted small">
                          {p.category} · {p.count} {p.count === 1 ? "vez" : "vezes"} · média {brl0(p.total / p.count)} por compra
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {sorted.length > 5 && (
                  <button type="button" className="link" onClick={() => setAllPlaces(!allPlaces)}>{allPlaces ? "Ver menos" : "Ver mais"}</button>
                )}
                <p className="muted small">Agrupa pela descrição do lançamento. Gastos fixos ficam de fora.</p>
              </section>
            );
          })()}
          {s.months === 0 && <div className="card muted">Nenhum gasto lançado nesse período.</div>}
        </>
      )}
    </>
  );
}

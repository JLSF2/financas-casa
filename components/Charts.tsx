"use client";
import { useState } from "react";
import { brl } from "./format";

/** Barras horizontais: gasto por categoria (uma série). Se houver limite, mostra a marca e o status. */
export function CategoryBars({
  data,
  limits = {},
}: {
  data: { label: string; value: number }[];
  limits?: Record<string, number>;
}) {
  const max = Math.max(...data.map((d) => Math.max(d.value, limits[d.label] ?? 0)), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <ul className="hbars">
      {data.map((d) => {
        const lim = limits[d.label];
        const pct = lim ? d.value / lim : 0;
        const status = !lim ? null : pct > 1 ? "critical" : pct >= 0.8 ? "warning" : "good";
        return (
          <li key={d.label} title={`${d.label}: ${brl(d.value)} (${Math.round((d.value / total) * 100)}% do mês)`}>
            <div className="hbar-head">
              <span>
                {status === "critical" && <span className="st critical" aria-label="acima do limite">✕ </span>}
                {status === "warning" && <span className="st warning" aria-label="perto do limite">! </span>}
                {d.label}
              </span>
              <span className="num">
                {brl(d.value)}
                {lim ? <span className="muted small"> de {brl(lim)} · {Math.round(pct * 100)}%</span> : null}
              </span>
            </div>
            <div className="hbar-track">
              <div className={`hbar ${status === "critical" ? "over" : ""}`} style={{ width: `${(d.value / max) * 100}%` }} />
              {lim ? <div className="hbar-limit" style={{ left: `${(lim / max) * 100}%` }} /> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Colunas: gasto por dia do mês, com tooltip ao tocar/passar o mouse. */
export function DailyColumns({ values, month }: { values: number[]; month: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 360, H = 150, padL = 2, padB = 18, padT = 6;
  const n = values.length;
  const max = Math.max(...values, 1);
  const slot = (W - padL) / n;
  const bw = Math.max(slot - 2, 2); // 2px de espaço entre colunas
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const [yy, mm] = month.split("-");
  return (
    <div className="cols-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="cols" role="img" aria-label="Gasto por dia do mês"
        onMouseLeave={() => setHover(null)}>
        <line x1={padL} x2={W} y1={H - padB} y2={H - padB} className="axis" />
        {values.map((v, i) => {
          const x = padL + i * slot;
          const top = y(v);
          const h = H - padB - top;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <rect x={x} y={padT} width={slot} height={H - padT - padB} fill="transparent" />
              {v > 0 && (
                <g className={hover === i ? "col active" : "col"}>
                  <rect x={x + 1} y={top} width={bw} height={h} rx={Math.min(4, h / 2)} />
                  <rect x={x + 1} y={top + h / 2} width={bw} height={h / 2} />
                </g>
              )}
              {(i === 0 || (i + 1) % 5 === 0) && (
                <text x={x + slot / 2} y={H - 4} className="tick">{i + 1}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="tooltip" aria-live="polite">
        {hover !== null
          ? `${String(hover + 1).padStart(2, "0")}/${mm}/${yy}: ${brl(values[hover])}`
          : "Toque numa coluna para ver o dia"}
      </div>
    </div>
  );
}

/** Barra de consumo do orçamento com status (ícone + texto, nunca só cor). */
export function BudgetMeter({ spent, budget }: { spent: number; budget: number }) {
  const pct = budget > 0 ? spent / budget : 0;
  const status = pct > 1 ? "critical" : pct >= 0.8 ? "warning" : "good";
  const text = { good: "✓ Dentro do orçamento", warning: "! Perto do limite", critical: "✕ Orçamento estourado" }[status];
  return (
    <div className="meter-wrap">
      <div className="meter-track" role="progressbar" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}>
        <div className={`meter ${status}`} style={{ width: `${Math.min(pct, 1) * 100}%` }} />
      </div>
      <div className="meter-legend">
        <span className={`status ${status}`}>{text}</span>
        <span className="muted">{Math.round(pct * 100)}% usado</span>
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import { brl, monthLabel, monthShort } from "./format";
import Delta from "./Delta";

type M = { month: string; total: number; budget: number };

/** Colunas com o total de cada mês e um traço marcando o orçamento. */
export default function MonthlyChart({ data }: { data: M[] }) {
  const [sel, setSel] = useState<number | null>(data.length ? data.length - 1 : null);
  const W = 360, H = 170, padT = 8, padB = 20;
  const n = Math.max(data.length, 1);
  const max = Math.max(...data.map((d) => Math.max(d.total, d.budget)), 1) * 1.05;
  const slot = W / n;
  const bw = Math.min(Math.max(slot - 2, 2), 36);
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const hasBudget = data.some((d) => d.budget > 0);
  const labelEvery = Math.ceil(n / 8);
  const s = sel !== null ? data[sel] : null;
  return (
    <div>
      {hasBudget && (
        <div className="legend">
          <span><i className="sw-bar" /> Gasto</span>
          <span><i className="sw-dash" /> Orçamento</span>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="cols" role="img" aria-label="Gasto por mês">
        <line x1={0} x2={W} y1={H - padB} y2={H - padB} className="axis" />
        {data.map((d, i) => {
          const cx = i * slot + slot / 2;
          const top = y(d.total);
          const h = H - padB - top;
          return (
            <g key={d.month} onMouseEnter={() => setSel(i)} onClick={() => setSel(i)}>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
              {d.total > 0 && (
                <g className={sel === i ? "col active" : "col"}>
                  <rect x={cx - bw / 2} y={top} width={bw} height={h} rx={Math.min(4, h / 2)} />
                  <rect x={cx - bw / 2} y={top + h / 2} width={bw} height={h / 2} />
                </g>
              )}
              {d.budget > 0 && (
                <line x1={cx - bw / 2 - 3} x2={cx + bw / 2 + 3} y1={y(d.budget)} y2={y(d.budget)} className="budget-mark" />
              )}
              {i % labelEvery === 0 && (
                <text x={cx} y={H - 5} className="tick">{monthShort(d.month)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="tooltip" aria-live="polite">
        {s ? (
          <>
            <strong>{monthLabel(s.month)}</strong>: {brl(s.total)}
            {s.budget > 0 && <> de {brl(s.budget)}</>}
            {sel! > 0 && <> · vs mês anterior <Delta cur={s.total} prev={data[sel! - 1].total} /></>}
          </>
        ) : "Toque numa coluna para ver o mês"}
      </div>
    </div>
  );
}

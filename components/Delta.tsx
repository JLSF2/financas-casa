import { brl, pct } from "./format";

/** Variação entre dois valores. Subir gasto = ruim (▲ vermelho), cair = bom (▼ verde). Seta + sinal, nunca só cor. */
export default function Delta({ cur, prev, showValue = false }: { cur: number; prev: number; showValue?: boolean }) {
  if (prev === 0 && cur === 0) return <span className="delta flat">–</span>;
  if (prev === 0) return <span className="delta up" title="Sem gastos no mês de comparação">▲ novo</span>;
  const d = (cur - prev) / prev;
  const cls = Math.abs(d) < 0.0005 ? "flat" : d > 0 ? "up" : "down";
  const arrow = cls === "flat" ? "=" : d > 0 ? "▲" : "▼";
  return (
    <span className={`delta ${cls}`}>
      {arrow} {d > 0 ? "+" : ""}{pct(d)}
      {showValue && <span className="delta-abs"> ({cur - prev >= 0 ? "+" : "−"}{brl(Math.abs(cur - prev))})</span>}
    </span>
  );
}

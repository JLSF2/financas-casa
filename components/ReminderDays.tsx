"use client";
import { DAY_OPTIONS, PRESETS } from "./reminderRules";

/** Escolha dos dias de aviso. Lista vazia = padrão da tela Vencimentos. */
export default function ReminderDays({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const toggle = (d: number) => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => b - a));
  return (
    <div className="reminders">
      <div className="chips">
        <button type="button" className={!days.length ? "chip on" : "chip"} aria-pressed={!days.length} onClick={() => onChange([])}>Padrão</button>
        {PRESETS.map((p) => (
          <button type="button" key={p.label} className={same(days, p.days) ? "chip on" : "chip"} aria-pressed={same(days, p.days)}
            onClick={() => onChange([...p.days])}>{p.label}</button>
        ))}
      </div>
      <div className="muted small">Ou escolha os dias (um aviso por dia, às 8h):</div>
      <div className="chips" role="group" aria-label="Dias de aviso">
        {DAY_OPTIONS.map((o) => (
          <button type="button" key={o.d} className={days.includes(o.d) ? "chip on" : "chip"} aria-pressed={days.includes(o.d)}
            onClick={() => toggle(o.d)}>{o.label}</button>
        ))}
      </div>
      {!days.length && <p className="muted small" style={{ margin: 0 }}>Padrão: o aviso da tela Vencimentos (alguns dias antes, no dia e no dia seguinte).</p>}
    </div>
  );
}

"use client";
import { DAY_OPTIONS, PRESETS, REMINDER_HOURS, type ReminderHours } from "./reminderRules";

const EMPTY: ReminderHours = { base: [], dueExtra: [] };

/** Horários de aviso: base (todos os dias escolhidos) + extras no dia do vencimento. */
export function HoursPicker({ hours, onChange, label = "Horários" }: { hours: ReminderHours; onChange: (h: ReminderHours) => void; label?: string }) {
  const toggle = (list: number[], h: number) => (list.includes(h) ? list.filter((x) => x !== h) : [...list, h].sort((a, b) => a - b));
  return (
    <>
      <div className="muted small">{label}</div>
      <div className="hours" role="group" aria-label={label}>
        {REMINDER_HOURS.map((h) => {
          const on = hours.base.includes(h);
          return (
            <button type="button" key={h} className={on ? "hour on" : "hour"} aria-pressed={on}
              onClick={() => onChange({ base: toggle(hours.base, h), dueExtra: hours.dueExtra.filter((x) => x !== h) })}>{h}h</button>
          );
        })}
      </div>
      <div className="muted small">No dia do vencimento, avisar também às:</div>
      <div className="hours" role="group" aria-label="Horários extras no dia do vencimento">
        {REMINDER_HOURS.map((h) => {
          const inBase = hours.base.includes(h);
          const on = inBase || hours.dueExtra.includes(h);
          return (
            <button type="button" key={h} className={on ? "hour on" : "hour"} aria-pressed={on} disabled={inBase}
              onClick={() => onChange({ ...hours, dueExtra: toggle(hours.dueExtra, h) })}>{h}h</button>
          );
        })}
      </div>
    </>
  );
}

/** Dias e horários de aviso de uma conta. Sem dias escolhidos = padrão da tela Vencimentos. */
export default function ReminderDays({ days, hours, onChange }: {
  days: number[]; hours: ReminderHours; onChange: (days: number[], hours: ReminderHours) => void;
}) {
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x));
  const h = hours.base.length ? hours : { base: [8], dueExtra: [] };
  const toggle = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => b - a);
    onChange(next, next.length ? h : EMPTY);
  };
  return (
    <div className="reminders">
      <div className="chips">
        <button type="button" className={!days.length ? "chip on" : "chip"} aria-pressed={!days.length} onClick={() => onChange([], EMPTY)}>Padrão</button>
        {PRESETS.map((p) => (
          <button type="button" key={p.label} className={same(days, p.days) ? "chip on" : "chip"} aria-pressed={same(days, p.days)}
            onClick={() => onChange([...p.days], h)}>{p.label}</button>
        ))}
      </div>
      <div className="muted small">Ou escolha os dias:</div>
      <div className="chips" role="group" aria-label="Dias de aviso">
        {DAY_OPTIONS.map((o) => (
          <button type="button" key={o.d} className={days.includes(o.d) ? "chip on" : "chip"} aria-pressed={days.includes(o.d)}
            onClick={() => toggle(o.d)}>{o.label}</button>
        ))}
      </div>
      {days.length > 0
        ? <HoursPicker hours={h} onChange={(nh) => onChange(days, nh)} label="Horários (em cada dia escolhido)" />
        : <p className="muted small" style={{ margin: 0 }}>Padrão: os dias e horários da tela Vencimentos.</p>}
    </div>
  );
}

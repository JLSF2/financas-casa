"use client";
import { monthLabel, shiftMonth } from "./format";

export default function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="month-picker">
      <button aria-label="Mês anterior" onClick={() => onChange(shiftMonth(month, -1))}>‹</button>
      <span>{monthLabel(month)}</span>
      <button aria-label="Próximo mês" onClick={() => onChange(shiftMonth(month, 1))}>›</button>
    </div>
  );
}

"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import MonthPicker from "@/components/MonthPicker";
import { brl, monthLabel, parseBRL, todayLocal } from "@/components/format";

type Budget = { month: string; amount: number };

function OrcamentoInner() {
  const params = useSearchParams();
  const [month, setMonth] = useState(() => params.get("month") ?? todayLocal().slice(0, 7));
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [value, setValue] = useState("");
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
    setValue(b && b.amount ? String(b.amount).replace(".", ",") : "");
  }, [month, budgets]);

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const amount = parseBRL(value);
    if (!isFinite(amount) || amount < 0) return setMsg("Valor inválido.");
    const res = await fetch("/api/budget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, amount }),
    });
    const json = await res.json();
    setMsg(res.ok ? `Orçamento de ${monthLabel(month)}: ${brl(amount)}` : json.error);
    load();
  }

  const prev = budgets.filter((b) => b.month < month && b.amount > 0).at(-1);

  return (
    <>
      <header className="page-head">
        <h1>Orçamento mensal</h1>
        <MonthPicker month={month} onChange={setMonth} />
      </header>
      <form className="card form" onSubmit={save}>
        <label>
          Quanto a casa pode gastar em {monthLabel(month)}?
          <input className="big" inputMode="decimal" placeholder="0,00" value={value}
            onChange={(e) => setValue(e.target.value)} />
        </label>
        {prev && !value && (
          <button type="button" className="link" onClick={() => setValue(String(prev.amount).replace(".", ","))}>
            Usar o mesmo de {monthLabel(prev.month)} ({brl(prev.amount)})
          </button>
        )}
        <button className="primary">Salvar orçamento</button>
        {msg && <div className="ok" role="status">{msg}</div>}
      </form>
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

export default function Orcamento() {
  return <Suspense><OrcamentoInner /></Suspense>;
}

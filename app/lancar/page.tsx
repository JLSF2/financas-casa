"use client";
import { useEffect, useRef, useState } from "react";
import { brl, parseBRL, todayLocal } from "@/components/format";
import { enqueue } from "@/components/offline";

type Config = { categories: string[]; people: string[]; methods: string[] };
const CONFIG_KEY = "casa-financas:config";
const LAST_KEY = "casa-financas:last";

export default function Lancar() {
  const [config, setConfig] = useState<Config | null>(null);
  const [date, setDate] = useState(todayLocal());
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [method, setMethod] = useState("Pix");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cached = localStorage.getItem(CONFIG_KEY);
    const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
    if (last.paidBy) setPaidBy(last.paidBy);
    if (last.method === "Pix" || last.method === "Cartão") setMethod(last.method);
    const apply = (c: Config) => {
      setConfig(c);
      setCategory((cur) => cur || c.categories[0]);
      setPaidBy((cur) => cur || c.people[0]);
    };
    if (cached) apply(JSON.parse(cached));
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: Config) => {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
        apply(c);
      })
      .catch(() => {});
  }, []);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const value = parseBRL(amount);
    if (!isFinite(value) || value <= 0) {
      setMsg({ kind: "err", text: "Informe um valor maior que zero." });
      return;
    }
    const body = { date, amount: value, description: description.trim(), category, paidBy, method };
    localStorage.setItem(LAST_KEY, JSON.stringify({ paidBy, method }));
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(json.error ?? "Erro ao salvar"), { server: true });
      setMsg({ kind: "ok", text: `Salvo: ${body.description} ${brl(value)}` });
    } catch (e) {
      if ((e as { server?: boolean }).server) {
        setMsg({ kind: "err", text: (e as Error).message });
        setBusy(false);
        return;
      }
      enqueue(body);
      setMsg({ kind: "ok", text: "Sem conexão: guardado no celular e será enviado depois." });
    }
    setAmount("");
    setDescription("");
    setBusy(false);
    amountRef.current?.focus();
  }

  return (
    <>
      <header className="page-head"><h1>Lançar gasto</h1></header>
      <form className="card form" onSubmit={submit}>
        <label>
          Valor (R$)
          <input ref={amountRef} className="big" inputMode="decimal" placeholder="0,00" value={amount}
            onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </label>
        <label>
          Descrição
          <input value={description} onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: feira do sábado" required maxLength={200} />
        </label>
        <label>
          Categoria
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {(config?.categories ?? ["Outros"]).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <fieldset>
          <legend>Pagou como?</legend>
          <div className="seg" role="radiogroup" aria-label="Forma de pagamento">
            {["Pix", "Cartão"].map((m) => (
              <button type="button" key={m} role="radio" aria-checked={method === m}
                className={method === m ? "seg-btn on" : "seg-btn"} onClick={() => setMethod(m)}>
                {m === "Pix" ? "◆ Pix" : "▭ Cartão"}
              </button>
            ))}
          </div>
          <div className="chips small-chips">
            {(config?.methods ?? []).filter((m) => m !== "Pix" && m !== "Cartão").map((m) => (
              <button type="button" key={m} className={method === m ? "chip on" : "chip"}
                aria-pressed={method === m} onClick={() => setMethod(m)}>{m}</button>
            ))}
          </div>
        </fieldset>
        <div>
          <label>
            Data
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>
        <fieldset>
          <legend>Quem pagou</legend>
          <div className="chips">
            {(config?.people ?? []).map((p) => (
              <button type="button" key={p} className={paidBy === p ? "chip on" : "chip"}
                aria-pressed={paidBy === p} onClick={() => setPaidBy(p)}>{p}</button>
            ))}
          </div>
        </fieldset>
        <button className="primary" disabled={busy}>{busy ? "Salvando..." : "Salvar gasto"}</button>
        {msg && <div className={msg.kind === "ok" ? "ok" : "error"} role="status">{msg.text}</div>}
      </form>
    </>
  );
}

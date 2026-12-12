"use client";
import { useEffect, useState } from "react";
import BackLink from "@/components/BackLink";
import MoneyInput, { toCents } from "@/components/MoneyInput";
import { brl } from "@/components/format";
import ReminderDays from "@/components/ReminderDays";
import { describeDays, describeHours, type ReminderHours } from "@/components/reminderRules";

type Fixed = {
  row: number; id: string; description: string; category: string; amount: number;
  day: number; paidBy: string; method: string; active: boolean; lastMonth: string; card: string;
  months: number; launched: number; dueDay: number; remindDays: number[]; remindHours: ReminderHours;
};
const finished = (x: Fixed) => x.months > 0 && x.launched >= x.months;
type Config = { categories: string[]; people: string[]; methods: string[] };
const METHODS = ["Pix", "Cartão", "Dinheiro", "Mensalidade"];
const empty = { description: "", category: "", cents: 0, day: "5", paidBy: "", method: "Pix", active: true, card: "", limited: false, months: "12", remind: false, dueDay: "", remindDays: [] as number[], remindHours: { base: [], dueExtra: [] } as ReminderHours };

export default function Fixos() {
  const [list, setList] = useState<Fixed[] | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState<{ name: string }[]>([]);

  async function load() {
    const r = await fetch("/api/fixed", { cache: "no-store" });
    const j = await r.json();
    if (r.ok) setList(j.fixed);
    else setMsg(j.error);
  }
  useEffect(() => {
    load();
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => {});
    fetch("/api/cards").then((r) => r.json()).then((j) => setCards(j.cards ?? [])).catch(() => {});
  }, []);

  function open(x: Fixed | null) {
    setMsg(null);
    if (!x) {
      setF({ ...empty, category: config?.categories[0] ?? "Outros", paidBy: config?.people[0] ?? "" });
      setEditing("new");
    } else {
      setF({ description: x.description, category: x.category, cents: toCents(x.amount), day: String(x.day),
        paidBy: x.paidBy, method: x.method, active: x.active, card: x.card,
        limited: x.months > 0, months: String(x.months || 12),
        remind: x.dueDay > 0, dueDay: x.dueDay ? String(x.dueDay) : "", remindDays: x.remindDays ?? [], remindHours: x.remindHours ?? { base: [], dueExtra: [] } });
      setEditing(x.row);
    }
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (f.cents <= 0) return setMsg("Informe o valor.");
    const day = Number(f.day);
    if (!(day >= 1 && day <= 31)) return setMsg("O dia do mês precisa ser entre 1 e 31.");
    const months = f.limited ? Number(f.months) : 0;
    const dueDay = f.remind ? Number(f.dueDay || f.day) : 0;
    if (f.remind && !(dueDay >= 1 && dueDay <= 31)) return setMsg("O dia do vencimento precisa ser entre 1 e 31.");
    if (f.limited && !(months >= 1 && months <= 600)) return setMsg("Informe por quantos meses (de 1 a 600).");
    setBusy(true);
    const r = await fetch("/api/fixed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, months, dueDay, remindDays: f.remind ? f.remindDays : [], remindHours: f.remind && f.remindDays.length ? f.remindHours : { base: [], dueExtra: [] }, day: Number(f.day), card: f.method === "Cartão" ? f.card : "", amount: f.cents / 100, row: editing === "new" ? undefined : editing }),
    });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return setMsg(j.error);
    setEditing(null);
    await load();
    const n = j.added?.length ?? 0;
    setMsg(n ? `Salvo. Como o dia já chegou, ${n === 1 ? "o gasto foi lançado" : `${n} gastos foram lançados`} neste mês.` : "Salvo. Ele será lançado automaticamente quando o dia chegar.");
  }

  async function runNow() {
    setBusy(true);
    const r = await fetch("/api/fixed", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "run" }),
    });
    const j = await r.json();
    setBusy(false);
    setMsg(r.ok ? (j.added.length ? `${j.added.length} gasto(s) fixo(s) lançado(s) neste mês.` : "Nada pendente: os fixos deste mês já foram lançados ou o dia ainda não chegou.") : j.error);
    load();
  }

  const total = (list ?? []).filter((x) => x.active && !finished(x)).reduce((s, x) => s + x.amount, 0);

  return (
    <>
      {editing !== null
        ? <BackLink href="/fixos" label="Gastos fixos" onClick={() => setEditing(null)} />
        : <BackLink href="/mais" label="Mais" />}
      <header className="page-head">
        <h1>{editing === "new" ? "Novo gasto fixo" : editing !== null ? "Editar gasto fixo" : "Gastos fixos"}</h1>
        {editing === null && <button className="chip on" onClick={() => open(null)}>+ Novo</button>}
      </header>

      {editing !== null ? (
        <form className="card form" onSubmit={save}>
          <label>Valor<MoneyInput className="big" cents={f.cents} onChange={(c) => setF({ ...f, cents: c })} /></label>
          <label>Descrição
            <input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })}
              placeholder="Ex.: Aluguel, Internet, Netflix" required maxLength={200} />
          </label>
          <div className="row2">
            <label>Categoria
              <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
                {(config?.categories ?? [f.category]).map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Dia do mês
              <input type="number" inputMode="numeric" min={1} max={31} value={f.day} required
                onChange={(e) => setF({ ...f, day: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
            </label>
          </div>
          <fieldset>
            <legend>Pagou como?</legend>
            <div className="pay-grid">
              {METHODS.map((m) => (
                <button type="button" key={m} className={f.method === m ? "pay-btn on" : "pay-btn"}
                  aria-pressed={f.method === m} onClick={() => setF({ ...f, method: m })}>{m}</button>
              ))}
            </div>
            {f.method === "Cartão" && cards.length > 0 && (
              <div className="chips card-pick">
                {cards.map((c) => (
                  <button type="button" key={c.name} className={f.card === c.name ? "chip on" : "chip"}
                    aria-pressed={f.card === c.name} onClick={() => setF({ ...f, card: c.name })}>▭ {c.name}</button>
                ))}
              </div>
            )}
          </fieldset>
          <fieldset>
            <legend>Quem paga</legend>
            <div className="chips">
              {(config?.people ?? []).map((p) => (
                <button type="button" key={p} className={f.paidBy === p ? "chip on" : "chip"}
                  aria-pressed={f.paidBy === p} onClick={() => setF({ ...f, paidBy: p })}>{p}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Por quanto tempo?</legend>
            <div className="chips">
              <button type="button" className={!f.limited ? "chip on" : "chip"} aria-pressed={!f.limited}
                onClick={() => setF({ ...f, limited: false })}>Sem prazo</button>
              <button type="button" className={f.limited ? "chip on" : "chip"} aria-pressed={f.limited}
                onClick={() => setF({ ...f, limited: true })}>Número de meses</button>
            </div>
            {f.limited && (
              <label className="months-field">
                Quantos meses (contando o primeiro lançamento)
                <input type="number" inputMode="numeric" min={1} max={600} value={f.months} required aria-label="Quantos meses"
                  onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
              </label>
            )}
            {f.limited && editing !== "new" && (() => {
              const x = list?.find((y) => y.row === editing);
              return x && x.launched > 0 ? <p className="muted small">Já foi lançado {x.launched} {x.launched === 1 ? "vez" : "vezes"}.</p> : null;
            })()}
          </fieldset>
          <fieldset>
            <legend>Vencimento</legend>
            <label className="check">
              <input type="checkbox" checked={f.remind}
                onChange={(e) => setF({ ...f, remind: e.target.checked, dueDay: f.dueDay || f.day })} />
              Lembrar de pagar (notificação no celular)
            </label>
            {f.remind && (
              <label className="months-field">
                Dia do vencimento
                <input type="number" inputMode="numeric" min={1} max={31} value={f.dueDay} required aria-label="Dia do vencimento"
                  onChange={(e) => setF({ ...f, dueDay: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
              </label>
            )}
            {f.remind && <ReminderDays days={f.remindDays} hours={f.remindHours} onChange={(d, h) => setF({ ...f, remindDays: d, remindHours: h })} />}
          </fieldset>
          <label className="check">
            <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
            Ativo (lançar todo mês)
          </label>
          <button className="primary" disabled={busy}>{busy ? "Salvando..." : "Salvar"}</button>
          <button type="button" className="link" onClick={() => setEditing(null)}>Cancelar</button>
          {msg && <div className="error">{msg}</div>}
        </form>
      ) : (
        <>
          <section className="card">
            <p className="muted small" style={{ marginTop: 0 }}>
              Cada gasto fixo ativo é lançado sozinho todo mês, no dia escolhido, às 8h. Se algum dia ficar para trás,
              toque em &quot;Lançar pendentes&quot;.
            </p>
            {list === null && <p className="muted">Carregando...</p>}
            {list?.length === 0 && <p className="muted">Nenhum gasto fixo ainda. Toque em &quot;+ Novo&quot;.</p>}
            <ul className="list">
              {list?.map((x) => (
                <li key={x.row}>
                  <button className="list-link plain" onClick={() => open(x)}>
                    <div className="list-main">
                      <div>{x.description}{finished(x) ? <span className="muted small"> (encerrado)</span> : !x.active && <span className="muted small"> (pausado)</span>}</div>
                      <div className="muted small">Todo dia {x.day}{x.dueDay > 0 && ` · vence dia ${x.dueDay}`}{x.dueDay > 0 && x.remindDays?.length > 0 && ` (avisa ${describeDays(x.remindDays)} ${describeHours(x.remindHours)})`.replace(" )", ")")} · {x.category} · {x.method}{x.card && ` (${x.card})`}{x.paidBy && ` · ${x.paidBy}`}</div>
                      <div className="muted small">{x.months > 0 ? `${Math.min(x.launched, x.months)} de ${x.months} ${x.months === 1 ? "mês" : "meses"} lançados` : "Sem prazo"}</div>
                    </div>
                    <div className="num">{brl(x.amount)}</div>
                    <span className="edit-hint" aria-hidden>›</span>
                  </button>
                </li>
              ))}
            </ul>
            {total > 0 && <p className="small"><strong>Total fixo por mês: {brl(total)}</strong></p>}
          </section>
          <button className="primary" style={{ width: "100%" }} disabled={busy} onClick={runNow}>Lançar pendentes agora</button>
          {msg && <div className="card ok" style={{ marginTop: 14 }}>{msg}</div>}
        </>
      )}
    </>
  );
}

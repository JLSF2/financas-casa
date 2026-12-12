"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import BackLink from "@/components/BackLink";
import { brl, dateBR } from "@/components/format";
import { HoursPicker } from "@/components/ReminderDays";
import type { ReminderHours } from "@/components/reminderRules";

type Due = { key: string; kind: "fixo" | "fatura"; title: string; amount: number; dueDate: string; who: string; paid: boolean; daysLeft: number };
type Settings = { daysBefore: number; to: "dono" | "todos"; hours: ReminderHours };

function when(d: number) {
  if (d === 0) return "vence hoje";
  if (d === 1) return "vence amanhã";
  if (d > 1) return `vence em ${d} dias`;
  return `venceu há ${-d} ${d === -1 ? "dia" : "dias"}`;
}

export default function Vencimentos() {
  const [dues, setDues] = useState<Due[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/dues", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setDues(j.dues);
    setSettings(j.settings);
  }
  useEffect(() => { load(); }, []);

  async function toggle(d: Due) {
    setBusy(d.key);
    const r = await fetch("/api/dues", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: d.key, paid: !d.paid }),
    });
    setBusy(null);
    if (!r.ok) return setMsg((await r.json()).error);
    setDues((list) => list?.map((x) => (x.key === d.key ? { ...x, paid: !d.paid } : x)) ?? null);
  }

  async function saveSettings(s: Settings) {
    setSettings(s);
    const r = await fetch("/api/dues", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "settings", ...s }),
    });
    setMsg(r.ok ? "Lembretes atualizados." : (await r.json()).error);
  }

  const open = (dues ?? []).filter((d) => !d.paid && d.daysLeft >= -10);
  const done = (dues ?? []).filter((d) => d.paid);
  const total = open.filter((d) => d.kind === "fixo" && d.daysLeft <= 30).reduce((s, d) => s + d.amount, 0);

  const item = (d: Due) => (
    <li key={d.key}>
      <div className="list-link plain">
        <div className="list-main">
          <div>{d.title}{" "}
            {!d.paid && d.daysLeft < 0 && <span className="st critical" aria-hidden>✕</span>}
            {!d.paid && d.daysLeft >= 0 && d.daysLeft <= (settings?.daysBefore ?? 3) && <span className="st warning" aria-hidden>!</span>}
          </div>
          <div className="muted small">
            {dateBR(d.dueDate)} · {d.paid ? "pago" : when(d.daysLeft)}{d.who && ` · ${d.who}`}
          </div>
        </div>
        {d.kind === "fixo"
          ? <div className="num">{brl(d.amount)}</div>
          : <div className="num muted small" title="Só os gastos da casa lançados neste cartão; a fatura real pode ter outras compras">
              {d.amount > 0 ? <>{brl(d.amount)}<br />da casa</> : "fatura"}
            </div>}
        <button className={d.paid ? "chip" : "chip on"} disabled={busy === d.key} onClick={() => toggle(d)}
          aria-label={d.paid ? `Desmarcar ${d.title} como pago` : `Marcar ${d.title} como pago`}>
          {d.paid ? "Desfazer" : "Paguei"}
        </button>
      </div>
    </li>
  );

  return (
    <>
      <BackLink href="/mais" label="Mais" />
      <header className="page-head"><h1>Vencimentos</h1></header>

      <section className="card">
        <h2>A pagar{total > 0 && <span className="muted small"> · {brl(total)} em contas fixas nos próximos 30 dias</span>}</h2>
        {dues === null && !msg && <p className="muted">Carregando...</p>}
        {dues && open.length === 0 && (
          <p className="muted">
            Nada a pagar por agora. Para receber lembretes, informe o dia do vencimento em{" "}
            <Link href="/fixos">Gastos fixos</Link> e cadastre seus cartões em <Link href="/fatura">Fatura do cartão</Link>.
          </p>
        )}
        <ul className="list">{open.map(item)}</ul>
      </section>

      {done.length > 0 && (
        <section className="card">
          <h2>Pagos</h2>
          <ul className="list">{done.map(item)}</ul>
        </section>
      )}

      {settings && (
        <section className="card form">
          <h2>Lembretes</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Os avisos param quando a conta é marcada como paga. Abaixo fica o padrão: alguns dias antes, no dia e no dia seguinte,
            nos horários escolhidos. Para outra regra numa conta, edite o gasto fixo ou o cartão. Os horários são aproximados:
            o aviso pode chegar até 1 hora depois (limite do plano grátis da Vercel).
            Os celulares precisam estar com as <Link href="/notificacoes">notificações ativadas</Link>.
          </p>
          <fieldset>
            <legend>Padrão: avisar quantos dias antes</legend>
            <div className="chips">
              {[1, 2, 3, 5, 7].map((n) => (
                <button type="button" key={n} className={settings.daysBefore === n ? "chip on" : "chip"} aria-pressed={settings.daysBefore === n}
                  onClick={() => saveSettings({ ...settings, daysBefore: n })}>{n} {n === 1 ? "dia" : "dias"}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Padrão: horários</legend>
            <HoursPicker hours={settings.hours} label="Horários (em cada dia de aviso)"
              onChange={(h) => (h.base.length ? saveSettings({ ...settings, hours: h }) : setMsg("Deixe pelo menos um horário marcado."))} />
          </fieldset>
          <fieldset>
            <legend>Quem recebe</legend>
            <div className="chips">
              <button type="button" className={settings.to === "todos" ? "chip on" : "chip"} aria-pressed={settings.to === "todos"}
                onClick={() => saveSettings({ ...settings, to: "todos" })}>Os dois</button>
              <button type="button" className={settings.to === "dono" ? "chip on" : "chip"} aria-pressed={settings.to === "dono"}
                onClick={() => saveSettings({ ...settings, to: "dono" })}>Só quem paga</button>
            </div>
          </fieldset>
        </section>
      )}
      {msg && <div className="card muted small" role="status">{msg}</div>}
    </>
  );
}

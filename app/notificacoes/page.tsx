"use client";
import { useEffect, useState } from "react";
import BackLink from "@/components/BackLink";

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type State = "loading" | "unsupported" | "install" | "denied" | "off" | "on";

export default function Notificacoes() {
  const [state, setState] = useState<State>("loading");
  const [people, setPeople] = useState<string[]>([]);
  const [who, setWho] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((c) => { setPeople(c.people ?? []); setWho(c.people?.[0] ?? ""); }).catch(() => {});
    (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setState(ios && !standalone ? "install" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })();
  }, []);

  async function enable() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState("denied"); return; }
      const { publicKey } = await (await fetch("/api/push")).json();
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) });
      const r = await fetch("/api/push", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), who }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      setState("on");
      setMsg("Pronto! Os lembretes chegam às 8h e o resumo toda segunda-feira.");
    } catch (e) {
      setMsg(`Não foi possível ativar: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setBusy(false);
    setState("off");
    setMsg("Notificações desativadas neste aparelho.");
  }

  async function test() {
    setBusy(true);
    const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test" }) });
    const j = await r.json();
    setBusy(false);
    setMsg(r.ok ? `Teste enviado para ${j.sent} aparelho(s).` : j.error);
  }

  return (
    <>
      <BackLink href="/mais" label="Mais" />
      <header className="page-head"><h1>Notificações</h1></header>
      <section className="card form">
        <p style={{ margin: 0 }}>
          Às 8h chegam no celular os lembretes de contas e faturas a vencer (veja em Vencimentos). Toda segunda-feira chega também
          o resumo da semana: quanto vocês gastaram nos últimos 7 dias e quanto ainda dá para gastar por dia.
        </p>
        {state === "loading" && <p className="muted">Verificando...</p>}
        {state === "install" && (
          <div className="warn">
            No iPhone, as notificações só funcionam com o app instalado (iOS 16.4 ou mais novo). Abra este site no Safari,
            toque em Compartilhar e depois em <strong>Adicionar à Tela de Início</strong>. Abra o app pelo ícone e volte aqui.
          </div>
        )}
        {state === "unsupported" && <div className="warn">Este navegador não aceita notificações. O resumo continua aparecendo no Painel.</div>}
        {state === "denied" && (
          <div className="warn">As notificações foram bloqueadas. No iPhone: Ajustes &gt; Notificações &gt; Finanças e ative &quot;Permitir&quot;.</div>
        )}
        {state === "off" && (
          <>
            {people.length > 0 && (
              <fieldset>
                <legend>Este celular é de</legend>
                <div className="chips">
                  {people.map((p) => (
                    <button type="button" key={p} className={who === p ? "chip on" : "chip"} aria-pressed={who === p} onClick={() => setWho(p)}>{p}</button>
                  ))}
                </div>
              </fieldset>
            )}
            <button className="primary" disabled={busy} onClick={enable}>Ativar notificações neste celular</button>
          </>
        )}
        {state === "on" && (
          <>
            <div className="ok">✓ Notificações ativas neste celular.</div>
            <button className="primary" disabled={busy} onClick={test}>Enviar um teste agora</button>
            <button className="link" disabled={busy} onClick={disable}>Desativar neste celular</button>
          </>
        )}
        {msg && <div className="muted small" role="status">{msg}</div>}
      </section>
    </>
  );
}

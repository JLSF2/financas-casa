"use client";
import { useEffect, useState } from "react";
import BackLink from "@/components/BackLink";
import { cacheCategories } from "@/components/categoriesCache";

export default function Categorias() {
  const [cats, setCats] = useState<string[] | null>(null);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await fetch("/api/categories", { cache: "no-store" });
    const j = await r.json();
    if (!r.ok) return setMsg({ ok: false, text: j.error });
    setCats(j.categories);
    setUsage(j.usage);
    cacheCategories(j.categories);
  }
  useEffect(() => { load(); }, []);

  async function call(method: string, body: object, okText: string) {
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/categories", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: j.error });
      return false;
    }
    setCats(j.categories);
    cacheCategories(j.categories);
    setMsg({ ok: true, text: okText });
    load();
    return true;
  }

  async function add(ev: React.FormEvent) {
    ev.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (await call("POST", { name: n }, `Categoria "${n}" criada. Já aparece no Lançar e em Orçamento e limites.`)) setName("");
  }

  async function rename(from: string) {
    const to = editName.trim();
    if (!to || to === from) return setEditing(null);
    if (await call("PUT", { from, to }, `"${from}" agora se chama "${to}" (lançamentos, fixos e limites também foram atualizados).`)) setEditing(null);
  }

  async function remove(c: string) {
    const n = usage[c] ?? 0;
    const warn = n
      ? `\n\nOs ${n} lançamento(s) que já usam "${c}" continuam com esse nome na planilha.`
      : "";
    if (!confirm(`Remover a categoria "${c}"? O limite dela também sai.${warn}`)) return;
    await call("DELETE", { name: c }, `Categoria "${c}" removida.`);
  }

  return (
    <>
      <BackLink href="/mais" label="Mais" />
      <header className="page-head"><h1>Categorias</h1></header>

      <form className="card add-cat" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nova categoria, ex.: Viagem" maxLength={60} aria-label="Nome da nova categoria" />
        <button className="primary" disabled={busy || !name.trim()}>Criar</button>
      </form>
      {msg && <div className={`card ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</div>}

      <section className="card">
        {cats === null && <p className="muted">Carregando...</p>}
        <ul className="list">
          {cats?.map((c) => (
            <li key={c}>
              {editing === c ? (
                <form className="rename" onSubmit={(e) => { e.preventDefault(); rename(c); }}>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus maxLength={60} aria-label={`Novo nome para ${c}`} />
                  <button className="chip on" disabled={busy}>Salvar</button>
                  <button type="button" className="chip" onClick={() => setEditing(null)}>Cancelar</button>
                </form>
              ) : (
                <>
                  <div className="list-main">
                    <div>{c}</div>
                    <div className="muted small">{usage[c] ? `${usage[c]} lançamento(s)` : "Sem lançamentos"}</div>
                  </div>
                  <button className="chip" onClick={() => { setEditing(c); setEditName(c); }} aria-label={`Renomear ${c}`}>Renomear</button>
                  <button className="icon-btn" onClick={() => remove(c)} aria-label={`Remover ${c}`} disabled={busy}>×</button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

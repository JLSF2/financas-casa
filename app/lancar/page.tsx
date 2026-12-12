"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import BackLink from "@/components/BackLink";
import { useRouter, useSearchParams } from "next/navigation";
import { brl, todayLocal } from "@/components/format";
import { enqueue } from "@/components/offline";
import { cacheCategories } from "@/components/categoriesCache";
import MoneyInput, { toCents } from "@/components/MoneyInput";
import { receiptUrl, uploadReceipt } from "@/components/receipt";

type Config = { categories: string[]; people: string[]; methods: string[] };
type Original = { row: number; date: string; amount: number };
const CONFIG_KEY = "casa-financas:config";
const LAST_KEY = "casa-financas:last";
const METHODS = [
  { id: "Pix", icon: "◆" },
  { id: "Cartão", icon: "▭" },
  { id: "Dinheiro", icon: "$" },
  { id: "Mensalidade", icon: "↻" },
];
// Lançamentos antigos usavam Crédito/Débito.
const legacyMethod = (m: string) => (m === "Crédito" || m === "Débito" ? "Cartão" : m);

function ExpenseForm() {
  const params = useSearchParams();
  const router = useRouter();
  const editRow = Number(params.get("row")) || null;

  const [config, setConfig] = useState<Config | null>(null);
  const [date, setDate] = useState(todayLocal());
  const [cents, setCents] = useState(0);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [method, setMethod] = useState("Pix");
  const [original, setOriginal] = useState<Original | null>(null);
  const [installments, setInstallments] = useState(1);
  const [cards, setCards] = useState<{ name: string; owner: string }[]>([]);
  const [card, setCard] = useState("");
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [origin, setOrigin] = useState("");
  const [receipt, setReceipt] = useState(""); // ref já salvo
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(!!editRow);
  const [msg, setMsg] = useState<{ kind: "ok" | "err" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cached = localStorage.getItem(CONFIG_KEY);
    if (!editRow) {
      const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
      if (last.paidBy) setPaidBy(last.paidBy);
      if (METHODS.some((m) => m.id === last.method)) setMethod(last.method);
    }
    const apply = (raw: Partial<Config>) => {
      const c: Config = {
        categories: raw.categories?.length ? raw.categories : ["Outros"],
        people: raw.people ?? [],
        methods: raw.methods ?? [],
      };
      setConfig(c);
      setCategory((cur) => cur || c.categories[0]);
      setPaidBy((cur) => cur || c.people[0] || "");
    };
    if (cached) {
      try { apply(JSON.parse(cached)); } catch { localStorage.removeItem(CONFIG_KEY); }
    }
    const cachedCards = localStorage.getItem("casa-financas:cards");
    if (cachedCards) try { setCards(JSON.parse(cachedCards)); } catch {}
    fetch("/api/cards")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => {
        localStorage.setItem("casa-financas:cards", JSON.stringify(j.cards));
        setCards(j.cards);
      })
      .catch(() => {});
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: Config) => {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
        apply(c);
      })
      .catch(() => {});
  }, [editRow]);

  useEffect(() => {
    if (!editRow) return;
    setLoadingEdit(true);
    fetch(`/api/expenses?row=${editRow}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error);
        const e = json.expense;
        setDate(e.date);
        setCents(toCents(e.amount));
        setDescription(e.description);
        setCategory(e.category);
        setPaidBy(e.paidBy);
        setMethod(legacyMethod(e.method));
        setOriginal({ row: e.row, date: e.date, amount: e.amount });
        setOrigin(e.origin ?? "");
        setCard(e.card ?? "");
        setReceipt(e.receipt ?? "");
      })
      .catch((e) => setMsg({ kind: "err", text: e.message || "Erro ao carregar o lançamento" }))
      .finally(() => setLoadingEdit(false));
  }, [editRow]);

  // Sugere o último cartão usado por quem está pagando (ou o único cartão dela).
  useEffect(() => {
    if (editRow || method !== "Cartão" || !cards.length) return;
    if (card && cards.some((c) => c.name === card)) return;
    const last = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}").cardBy?.[paidBy];
    const own = cards.filter((c) => c.owner === paidBy);
    setCard(cards.some((c) => c.name === last) ? last : own.length === 1 ? own[0].name : cards.length === 1 ? cards[0].name : "");
  }, [method, paidBy, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (cents <= 0) {
      setMsg({ kind: "err", text: "Informe um valor maior que zero." });
      amountRef.current?.focus();
      return;
    }
    const value = cents / 100;
    const parc = !original && method === "Cartão" && installments > 1 ? installments : 1;
    if (method === "Cartão" && cards.length > 0 && !card) {
      setMsg({ kind: "err", text: "Escolha em qual cartão foi a compra." });
      return;
    }
    const body = {
      date, amount: value, description: description.trim(), category, paidBy, method, installments: parc,
      card: method === "Cartão" ? card : "",
    };
    setBusy(true);
    setMsg(null);

    let receiptRef: string | undefined = original ? receipt : undefined;
    let photoSkipped = false;
    if (photo && !original && typeof navigator !== "undefined" && !navigator.onLine) {
      // Sem internet não dá para enviar a foto: guarda o gasto sem ela.
      photoSkipped = true;
    } else if (photo) {
      try {
        receiptRef = await uploadReceipt(photo);
      } catch (e) {
        setBusy(false);
        return setMsg({ kind: "err", text: `${(e as Error).message}. O gasto não foi salvo; tente de novo ou remova a foto.` });
      }
    }
    Object.assign(body, receiptRef !== undefined ? { receipt: receiptRef } : {});

    if (original) {
      const res = await fetch("/api/expenses", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, row: original.row, original }),
      }).catch(() => null);
      const json = res ? await res.json().catch(() => ({})) : { error: "Sem conexão. Tente de novo." };
      setBusy(false);
      if (!res || !res.ok) return setMsg({ kind: "err", text: json.error ?? "Erro ao salvar" });
      router.push(`/?month=${date.slice(0, 7)}`);
      return;
    }

    const lastSaved = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
    localStorage.setItem(LAST_KEY, JSON.stringify({
      paidBy, method, cardBy: { ...(lastSaved.cardBy ?? {}), ...(card && method === "Cartão" ? { [paidBy]: card } : {}) },
    }));
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(json.error ?? "Erro ao salvar"), { server: true });
      let text = parc > 1
        ? `Salvo: ${body.description} em ${parc}x de ${brl(value / parc)} (uma parcela por mês)`
        : `Salvo: ${body.description} ${brl(value)}`;
      const a = json.alert as { category: string; spent: number; limit: number; pct: number } | null;
      if (a) {
        text += a.pct > 1
          ? `. Atenção: ${a.category} passou do limite (${brl(a.spent)} de ${brl(a.limit)}).`
          : `. Atenção: ${a.category} já usou ${Math.round(a.pct * 100)}% do limite (${brl(a.spent)} de ${brl(a.limit)}).`;
      }
      setMsg({ kind: a ? "warn" : "ok", text });
    } catch (e) {
      if ((e as { server?: boolean }).server) {
        setMsg({ kind: "err", text: (e as Error).message });
        setBusy(false);
        return;
      }
      enqueue(body);
      setMsg({ kind: photoSkipped ? "warn" : "ok", text: photoSkipped
        ? "Sem conexão: o gasto foi guardado no celular e será enviado depois, mas sem a foto. Anexe o comprovante editando o lançamento quando voltar a internet."
        : "Sem conexão: guardado no celular e será enviado depois." });
    }
    setCents(0);
    setDescription("");
    setInstallments(1);
    setPhoto(null);
    setPhotoPreview(null);
    setBusy(false);
    amountRef.current?.focus();
  }

  async function remove() {
    if (!original || !confirm(`Apagar "${description}" de ${brl(original.amount)}?`)) return;
    setBusy(true);
    const res = await fetch("/api/expenses", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(original),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ kind: "err", text: json.error ?? "Erro ao apagar" });
    router.push(`/?month=${original.date.slice(0, 7)}`);
  }

  async function createCategory() {
    const name = newCat.trim();
    if (!name) return;
    setBusy(true);
    const r = await fetch("/api/categories", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
    }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : { error: "Sem conexão" };
    setBusy(false);
    if (!r || !r.ok) return setMsg({ kind: "err", text: j.error ?? "Erro ao criar categoria" });
    setConfig((c) => (c ? { ...c, categories: j.categories } : c));
    cacheCategories(j.categories);
    setCategory(j.name);
    setNewCatOpen(false);
    setNewCat("");
  }

  const categories = config?.categories ?? ["Outros"];
  const editing = !!editRow;

  return (
    <>
      {editing && <BackLink href={`/?month=${(original?.date ?? date).slice(0, 7)}`} label="Painel" />}
      <header className="page-head">
        <h1>{editing ? "Editar lançamento" : "Lançar gasto"}</h1>
      </header>
      {loadingEdit ? (
        <div className="card muted">Carregando...</div>
      ) : (
        <form className="card form" onSubmit={submit}>
          {origin.startsWith("parc:") && (
            <div className="muted small">Parcela {origin.split(":")[2]}. As alterações valem só para esta parcela.</div>
          )}
          {origin.startsWith("fixo:") && (
            <div className="muted small">Lançado automaticamente pelos gastos fixos.</div>
          )}
          <label>
            {method === "Cartão" && installments > 1 && !editing ? "Valor total da compra" : "Valor"}
            <MoneyInput ref={amountRef} className="big" cents={cents} onChange={setCents} autoFocus={!editing} />
          </label>
          <label>
            Descrição
            <input value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: feira do sábado" required maxLength={200} />
          </label>
          <label>
            Categoria
            {newCatOpen ? (
              <div className="new-cat">
                <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Nome da nova categoria"
                  maxLength={60} autoFocus aria-label="Nome da nova categoria" />
                <button type="button" className="chip on" disabled={!newCat.trim() || busy} onClick={createCategory}>Criar</button>
                <button type="button" className="chip" onClick={() => { setNewCatOpen(false); setNewCat(""); }}>Cancelar</button>
              </div>
            ) : (
              <select value={category} onChange={(e) => {
                if (e.target.value === "__new__") { setNewCatOpen(true); return; }
                setCategory(e.target.value);
              }}>
                {!categories.includes(category) && category && <option>{category}</option>}
                {categories.map((c) => <option key={c}>{c}</option>)}
                <option value="__new__">+ Nova categoria...</option>
              </select>
            )}
          </label>
          <fieldset>
            <legend>Pagou como?</legend>
            <div className="pay-grid" role="radiogroup" aria-label="Forma de pagamento">
              {METHODS.map((m) => (
                <button type="button" key={m.id} role="radio" aria-checked={method === m.id}
                  className={method === m.id ? "pay-btn on" : "pay-btn"} onClick={() => setMethod(m.id)}>
                  <span className="pay-icon" aria-hidden>{m.icon}</span>
                  {m.id}
                </button>
              ))}
            </div>
            {method === "Cartão" && cards.length > 0 && (
              <div className="card-pick">
                <div className="muted small">Qual cartão?</div>
                <div className="chips">
                  {[...cards]
                    .sort((a, b) => Number(b.owner === paidBy) - Number(a.owner === paidBy))
                    .map((c) => (
                      <button type="button" key={c.name} className={card === c.name ? "chip on" : "chip"}
                        aria-pressed={card === c.name} onClick={() => setCard(c.name)}>▭ {c.name}</button>
                    ))}
                </div>
              </div>
            )}
            {method === "Cartão" && cards.length === 0 && (
              <div className="muted small card-pick">
                Dica: cadastre os cartões em Mais &gt; Fatura do cartão para separar as faturas.
              </div>
            )}
            {method === "Cartão" && !editing && (
              <label className="inline-select">
                Parcelas
                <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
                  {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "À vista" : `${n}x${cents ? ` de ${brl(cents / 100 / n)}` : ""}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!METHODS.some((m) => m.id === method) && method && (
              <div className="muted small">Registrado como &quot;{method}&quot;. Escolha uma opção para atualizar.</div>
            )}
          </fieldset>
          <fieldset>
            <legend>Comprovante (opcional)</legend>
            {(photoPreview || receipt) ? (
              <div className="receipt">
                <a href={photoPreview ?? receiptUrl(receipt)} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoPreview ?? receiptUrl(receipt)} alt="Comprovante" />
                </a>
                <button type="button" className="link" onClick={() => { setPhoto(null); setPhotoPreview(null); setReceipt(""); }}>
                  Remover foto
                </button>
              </div>
            ) : (
              <label className="photo-btn">
                <span aria-hidden>📷</span> Tirar ou escolher foto
                <input type="file" accept="image/*" capture="environment" hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setPhoto(f);
                    setPhotoPreview(URL.createObjectURL(f));
                  }} />
              </label>
            )}
          </fieldset>
          <label>
            Data
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <fieldset>
            <legend>Quem pagou</legend>
            <div className="chips">
              {[...(config?.people ?? []), ...(paidBy && !config?.people.includes(paidBy) ? [paidBy] : [])].map((p) => (
                <button type="button" key={p} className={paidBy === p ? "chip on" : "chip"}
                  aria-pressed={paidBy === p} onClick={() => setPaidBy(p)}>{p}</button>
              ))}
            </div>
          </fieldset>
          <button className="primary" disabled={busy}>
            {busy ? "Salvando..." : editing ? "Salvar alterações" : "Salvar gasto"}
          </button>
          {editing && original && (
            <button type="button" className="danger" disabled={busy} onClick={remove}>Apagar lançamento</button>
          )}
          {msg && <div className={msg.kind === "ok" ? "ok" : msg.kind === "warn" ? "warn" : "error"} role="status">{msg.text}</div>}
        </form>
      )}
    </>
  );
}

export default function Lancar() {
  return <Suspense><ExpenseForm /></Suspense>;
}

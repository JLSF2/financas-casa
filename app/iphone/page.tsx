"use client";
import { useEffect, useState } from "react";
import BackLink from "@/components/BackLink";
import { widgetScript } from "@/components/widgetScript";

export default function Iphone() {
  const [people, setPeople] = useState<string[]>([]);
  const [who, setWho] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [test, setTest] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch("/api/config").then((r) => r.json()).then((c) => { setPeople(c.people ?? []); setWho(c.people?.[0] ?? ""); }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!who) return;
    setToken(null);
    fetch(`/api/iphone?who=${encodeURIComponent(who)}`).then((r) => r.json()).then((j) => setToken(j.token ?? null)).catch(() => {});
  }, [who]);

  const api = token ? `${origin}/api/atalho?token=${token}` : "";

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setMsg(`${what} copiado.`); } catch { setMsg("Não consegui copiar. Toque e segure no texto para copiar."); }
  }
  async function regenerate() {
    if (!confirm(`Gerar um código novo para ${who}? O atalho e o widget antigos param de funcionar até você trocar o código neles.`)) return;
    const j = await (await fetch("/api/iphone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ who }) })).json();
    setToken(j.token ?? null);
    setMsg("Código novo gerado.");
  }
  async function tryIt() {
    if (!test.trim() || !api) return;
    const r = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: test }) });
    const j = await r.json();
    setMsg(j.mensagem ?? "Erro");
    if (r.ok) setTest("");
  }

  return (
    <>
      <BackLink href="/mais" label="Mais" />
      <header className="page-head"><h1>Siri e widget</h1></header>

      <section className="card form">
        {people.length > 0 && (
          <fieldset>
            <legend>Este iPhone é de</legend>
            <div className="chips">
              {people.map((p) => (
                <button type="button" key={p} className={who === p ? "chip on" : "chip"} aria-pressed={who === p} onClick={() => setWho(p)}>{p}</button>
              ))}
            </div>
          </fieldset>
        )}
        <label>
          Seu endereço pessoal (não compartilhe: quem tiver ele consegue lançar gastos)
          <input readOnly value={api || "Carregando..."} onFocus={(e) => e.target.select()} aria-label="Endereço pessoal dos atalhos" />
        </label>
        <div className="chips">
          <button type="button" className="chip on" disabled={!api} onClick={() => copy(api, "Endereço")}>Copiar endereço</button>
          <button type="button" className="chip" disabled={!token} onClick={regenerate}>Gerar código novo</button>
        </div>
      </section>

      <section className="card">
        <h2>Lançar pela Siri</h2>
        <p className="small" style={{ marginTop: 0 }}>Depois de configurar, é só dizer <strong>&quot;E aí Siri, gastei&quot;</strong>. A Siri pergunta e você responde, por exemplo, &quot;50 reais no mercado&quot; ou &quot;32,90 no iFood no cartão&quot;.</p>
        <ol className="steps small">
          <li>Copie o endereço acima.</li>
          <li>Abra o app <strong>Atalhos</strong>, toque em <strong>+</strong> e dê o nome <strong>Gastei</strong>.</li>
          <li>Adicione a ação <strong>Pedir Entrada</strong>. Em Pergunta, escreva: <em>Quanto e onde?</em></li>
          <li>Adicione <strong>Obter Conteúdo do URL</strong>. Cole o endereço no lugar do URL. Toque em <strong>Mostrar Mais</strong>: Método <strong>POST</strong>, Corpo da Solicitação <strong>JSON</strong>, adicione um campo de <strong>Texto</strong> com a chave <code>texto</code> e, no valor, escolha a variável <strong>Entrada Fornecida</strong>.</li>
          <li>Adicione <strong>Obter Valor do Dicionário</strong>: obter <strong>Valor</strong> para a chave <code>mensagem</code> em <strong>Conteúdo do URL</strong>.</li>
          <li>Adicione <strong>Falar Texto</strong> (ou <strong>Mostrar Resultado</strong>) com o <strong>Valor do Dicionário</strong>.</li>
          <li>Pronto. Teste dizendo &quot;E aí Siri, gastei&quot;.</li>
        </ol>
        <p className="muted small">O app descobre a categoria pelo lugar (se já lançaram ali antes) ou pelo nome. Se não falar como pagou, usa a forma que você costuma usar naquele lugar, ou Pix. O gasto entra no seu nome e dá para editar depois no Painel.</p>
        <div className="try">
          <input value={test} onChange={(e) => setTest(e.target.value)} placeholder='Testar aqui: "50 reais no mercado"' aria-label="Testar frase" />
          <button type="button" className="chip on" disabled={!test.trim() || !api} onClick={tryIt}>Lançar</button>
        </div>
      </section>

      <section className="card">
        <h2>Widget na tela de início</h2>
        <p className="small" style={{ marginTop: 0 }}>
          O iPhone não deixa sites terem widget próprio. O jeito grátis é o app <strong>Scriptable</strong> (da App Store), que roda um pequeno script e mostra quanto ainda dá para gastar.
        </p>
        <ol className="steps small">
          <li>Instale o <strong>Scriptable</strong> na App Store (grátis).</li>
          <li>Toque em <strong>Copiar script</strong> abaixo. No Scriptable, toque em <strong>+</strong>, cole, e dê o nome <strong>Finanças</strong>.</li>
          <li>Na tela de início, segure num espaço vazio, toque em <strong>Editar &gt; Adicionar Widget</strong>, escolha <strong>Scriptable</strong> e o tamanho.</li>
          <li>Segure o widget, toque em <strong>Editar Widget</strong> e em Script escolha <strong>Finanças</strong>.</li>
          <li>Também funciona na tela bloqueada: adicione o widget do Scriptable lá e escolha o mesmo script.</li>
        </ol>
        <p className="muted small">O iPhone atualiza widgets sozinho de tempos em tempos (cerca de 15 a 30 minutos). Tocar no widget abre o app.</p>
        <button type="button" className="primary" disabled={!api} onClick={() => copy(widgetScript(api, `${origin}/`), "Script")}>Copiar script</button>
      </section>

      {msg && <div className="card muted small" role="status">{msg}</div>}
    </>
  );
}

"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const ITEMS = [
  { href: "/orcamento", icon: "◉", title: "Orçamento e limites", sub: "Orçamento do mês e limite por categoria" },
  { href: "/categorias", icon: "▤", title: "Categorias", sub: "Criar, renomear ou remover categorias de gastos" },
  { href: "/fixos", icon: "↻", title: "Gastos fixos", sub: "Aluguel, internet, assinaturas lançados todo mês" },
  { href: "/fatura", icon: "▭", title: "Fatura do cartão", sub: "Gastos no cartão agrupados pela fatura" },
  { href: "/vencimentos", icon: "⏰", title: "Vencimentos", sub: "Contas e faturas a pagar, lembretes e marcar como pago" },
  { href: "/iphone", icon: "◎", title: "Siri e widget", sub: "Lançar gasto falando e ver quanto falta na tela do iPhone" },
  { href: "/notificacoes", icon: "✉", title: "Notificações", sub: "Ativar no celular: lembretes e resumo semanal" },
];

export default function Mais() {
  const [sheetUrl, setSheetUrl] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then((c) => setSheetUrl(c.sheetUrl)).catch(() => {});
  }, []);
  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }
  return (
    <>
      <header className="page-head"><h1>Mais</h1></header>
      <section className="card">
        <ul className="menu">
          {ITEMS.map((i) => (
            <li key={i.href}>
              <Link href={i.href}>
                <span className="menu-icon" aria-hidden>{i.icon}</span>
                <span className="menu-text">{i.title}<span className="menu-sub">{i.sub}</span></span>
                <span className="muted" aria-hidden>›</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <ul className="menu">
          {sheetUrl && (
            <li><a href={sheetUrl} target="_blank" rel="noreferrer">
              <span className="menu-icon" aria-hidden>▦</span><span className="menu-text">Abrir a planilha</span>
            </a></li>
          )}
          <li><button onClick={logout}>
            <span className="menu-icon" aria-hidden>⎋</span><span className="menu-text">Sair</span>
          </button></li>
        </ul>
      </section>
    </>
  );
}

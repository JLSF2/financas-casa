"use client";
import Link from "next/link";

/** Botão "‹ Voltar" no topo das telas internas. `onClick` permite fechar um formulário antes de sair. */
export default function BackLink({ href, label, onClick }: { href: string; label: string; onClick?: () => void }) {
  if (onClick) {
    return (
      <button type="button" className="back" onClick={onClick}>
        <span aria-hidden>‹</span> {label}
      </button>
    );
  }
  return (
    <Link href={href} className="back">
      <span aria-hidden>‹</span> {label}
    </Link>
  );
}

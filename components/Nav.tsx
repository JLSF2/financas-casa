"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/", label: "Painel", icon: "▤" },
  { href: "/lancar", label: "Lançar", icon: "＋" },
  { href: "/evolucao", label: "Evolução", icon: "↗" },
  { href: "/mais", label: "Mais", icon: "☰" },
];

const MORE = ["/mais", "/orcamento", "/categorias", "/fixos", "/fatura", "/notificacoes"];

export default function Nav() {
  const path = usePathname();
  if (path === "/login") return null;
  return (
    <nav className="tabbar" aria-label="Navegação principal">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={path === t.href || (t.href === "/mais" && MORE.some((m) => path.startsWith(m))) ? "tab active" : "tab"}>
          <span className="tab-icon" aria-hidden>{t.icon}</span>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/cliente/api";
import { useUsuario } from "./UsuarioContexto";

const LINKS = [
  { href: "/painel", texto: "Painel" },
  { href: "/alunos", texto: "Alunos" },
  { href: "/fotos", texto: "Fotos" },
  { href: "/revisao", texto: "Revisão" },
  { href: "/galeria", texto: "Galeria" },
  { href: "/registros", texto: "Registros do Aluno" },
];

export default function Menu() {
  const usuario = useUsuario();
  const caminho = usePathname();
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);

  // Fecha a gaveta do celular ao clicar fora dela.
  useEffect(() => {
    function aoClicar(e: MouseEvent) {
      const alvo = e.target as Node;
      if (!navRef.current?.contains(alvo) && !botaoRef.current?.contains(alvo)) setAberto(false);
    }
    document.addEventListener("click", aoClicar);
    return () => document.removeEventListener("click", aoClicar);
  }, []);

  async function alternarVisao() {
    await api("/api/visao", { method: "POST" });
    if (usuario.modoAdmin && caminho === "/professoras") router.push("/painel");
    router.refresh();
  }

  async function sair() {
    await api("/api/auth/sair", { method: "POST" }).catch(() => {});
    window.location.href = "/";
  }

  const links = usuario.modoAdmin ? [...LINKS, { href: "/professoras", texto: "Professoras" }] : LINKS;

  return (
    <>
      <div className="app-topbar-mobile">
        <button
          ref={botaoRef} className="mobile-menu-toggle" aria-label="Abrir menu"
          onClick={() => setAberto((a) => !a)}
        >
          ☰
        </button>
        <div className="app-topbar-mobile-brand">
          <img src="/img/arena-logo.png" alt="Colégio Arena" className="brand-logo" />
          <span className="app-topbar-mobile-title">PhotoClass</span>
        </div>
      </div>

      <aside className="app-sidebar">
        <div className="app-sidebar-brand">
          <img src="/img/arena-logo.png" alt="Colégio Arena" className="brand-logo" />
          <div className="app-header-titles">
            <span className="app-header-title">PhotoClass</span>
            <span className="app-header-subtitle">Colégio Arena</span>
          </div>
        </div>
        <nav ref={navRef} className={`app-header-nav${aberto ? " aberto" : ""}`}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={caminho === l.href ? "active" : ""} onClick={() => setAberto(false)}>
              {l.texto}
            </Link>
          ))}
          <div className="app-sidebar-footer">
            {usuario.ehAdmin && (
              <button className="btn-ghost" onClick={alternarVisao}>
                {usuario.modoAdmin ? "👤 Ver como Professor" : "🛠 Ver como Admin"}
              </button>
            )}
            <span className="app-header-email">{usuario.email}</span>
            <button className="btn-ghost" onClick={sair}>Sair</button>
          </div>
        </nav>
      </aside>
    </>
  );
}

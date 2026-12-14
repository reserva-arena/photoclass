"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/cliente/api";

/** Faixa no topo quando há fotos aguardando identificação (some na própria Revisão). */
export default function AlertaPendentes() {
  const caminho = usePathname();
  const [pendentes, setPendentes] = useState(0);

  useEffect(() => {
    let ativo = true;
    const carregar = () =>
      api<{ pendentes: number }>("/api/fotos/contagem-pendentes")
        .then((r) => ativo && setPendentes(r.pendentes))
        .catch(() => {});
    carregar();
    window.addEventListener("pendentes-mudaram", carregar);
    return () => {
      ativo = false;
      window.removeEventListener("pendentes-mudaram", carregar);
    };
  }, [caminho]);

  if (caminho === "/revisao" || pendentes === 0) return null;
  return (
    <Link href="/revisao" className="alerta-pendentes-banner">
      ⚠️ <strong>{pendentes} foto{pendentes > 1 ? "s" : ""}</strong> aguardando identificação — clique para resolver na Revisão
    </Link>
  );
}

"use client";

import { useEffect } from "react";

export type Progresso = { percentual: number; mensagem: string } | null;

/** Faixa de progresso + aviso do navegador se tentar fechar a aba no meio do envio. */
export default function BarraProgresso({ progresso }: { progresso: Progresso }) {
  useEffect(() => {
    if (!progresso) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [progresso]);

  if (!progresso) return null;
  return (
    <div className="processing-banner">
      <p className="processing-banner-warning">⚠️ Não feche esta aba nem saia do app enquanto processa</p>
      <div className="progress-bar">
        <div className="progress-bar-fill" style={{ width: `${Math.min(100, Math.max(0, progresso.percentual))}%` }} />
      </div>
      <p className="progress-text">{progresso.mensagem}</p>
    </div>
  );
}

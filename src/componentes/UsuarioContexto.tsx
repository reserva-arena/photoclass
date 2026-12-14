"use client";

import { createContext, useContext } from "react";

export type UsuarioTela = {
  email: string;
  ehAdmin: boolean;
  modoAdmin: boolean;
  /** null = todas as turmas (admin). [] = nenhuma turma liberada ainda. */
  turmas: string[] | null;
};

const Contexto = createContext<UsuarioTela | null>(null);

export function UsuarioProvider({ usuario, children }: { usuario: UsuarioTela; children: React.ReactNode }) {
  return <Contexto.Provider value={usuario}>{children}</Contexto.Provider>;
}

export function useUsuario(): UsuarioTela {
  const u = useContext(Contexto);
  if (!u) throw new Error("useUsuario fora do UsuarioProvider");
  return u;
}

/** Avisa a faixa de pendentes (e o painel) que algo mudou, sem recarregar a página. */
export function avisarPendentesMudaram() {
  window.dispatchEvent(new Event("pendentes-mudaram"));
}

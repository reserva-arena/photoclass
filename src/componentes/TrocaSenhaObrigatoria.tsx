"use client";

import { useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";

/** Primeiro acesso com a senha inicial: bloqueia o app até a professora criar a própria senha. */
export default function TrocaSenhaObrigatoria() {
  const [nova, setNova] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setSalvando(true);
    try {
      await api("/api/auth/senha", { body: { nova, confirmar } });
      window.location.reload();
    } catch (erro) {
      setErro(mensagemDe(erro));
      setSalvando(false);
    }
  }

  return (
    <div className="senha-temp-overlay">
      <div className="senha-temp-card">
        <h2>Defina sua senha</h2>
        <p className="card-subtitle">
          Você entrou com a senha inicial fornecida pela escola. Por segurança, defina agora uma senha só sua (mínimo 6
          caracteres) antes de continuar.
        </p>
        <form onSubmit={salvar} noValidate>
          <div className="field">
            <label htmlFor="senha-nova">Nova senha</label>
            <input
              type="password" id="senha-nova" autoComplete="new-password" placeholder="Mínimo 6 caracteres"
              value={nova} onChange={(e) => setNova(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="senha-confirmar">Confirmar nova senha</label>
            <input
              type="password" id="senha-confirmar" autoComplete="new-password" placeholder="Digite de novo"
              value={confirmar} onChange={(e) => setConfirmar(e.target.value)}
            />
          </div>
          {erro && <p className="error-message" role="alert">{erro}</p>}
          <button type="submit" className="btn-primary" disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar nova senha"}
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";

export default function FormLogin() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function entrar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro("");
    setAviso("");
    if (!email.trim() || !senha) {
      setErro("Preencha e-mail e senha.");
      return;
    }
    setCarregando(true);
    try {
      await api("/api/auth/entrar", { body: { email, senha } });
      window.location.href = "/painel";
    } catch (e) {
      setErro(mensagemDe(e));
      setCarregando(false);
    }
  }

  return (
    <form onSubmit={entrar} noValidate>
      <div className="field">
        <label htmlFor="email">E-mail</label>
        <input
          type="email" id="email" autoComplete="username" required
          placeholder="professora@colegioarena.com.br"
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="password">Senha</label>
        <input
          type="password" id="password" autoComplete="current-password" required
          placeholder="••••••••"
          value={senha} onChange={(e) => setSenha(e.target.value)}
        />
      </div>

      {erro && <p className="error-message" role="alert">{erro}</p>}
      {aviso && <p className="success-message" role="status">{aviso}</p>}

      <button type="submit" className="btn-primary" disabled={carregando}>
        <span>{carregando ? "Entrando..." : "Entrar"}</span>
      </button>
      <button
        type="button" className="btn-ghost" style={{ marginTop: 10, width: "100%" }}
        onClick={() => {
          setErro("");
          setAviso("Peça à coordenação do PhotoClass para redefinir sua senha. Você vai entrar com a senha inicial e criar uma nova.");
        }}
      >
        Esqueci minha senha
      </button>
    </form>
  );
}

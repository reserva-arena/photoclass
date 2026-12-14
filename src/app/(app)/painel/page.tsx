"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/cliente/api";
import { useUsuario } from "@/componentes/UsuarioContexto";

type Resumo = { alunos: number; turmasAtivas: string[]; pendentes: number };

export default function Painel() {
  const usuario = useUsuario();
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState(false);
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;

  useEffect(() => {
    if (semTurma) return;
    api<Resumo>("/api/resumo").then(setResumo).catch(() => setErro(true));
  }, [semTurma]);

  const primeiroNome = usuario.email.split("@")[0].split(".")[0];
  const subtitulo = semTurma
    ? "Nenhuma turma liberada ainda"
    : erro
      ? "Não foi possível carregar o resumo agora."
      : !resumo
        ? "Carregando resumo..."
        : usuario.turmas === null
          ? "Resumo geral do PhotoClass"
          : `Suas turmas: ${usuario.turmas.join(", ")}`;

  return (
    <main className="app-main">
      <section className="card">
        <h2>Bem-vindo(a), {primeiroNome.charAt(0).toUpperCase() + primeiroNome.slice(1)}!</h2>
        <p className="card-subtitle">{subtitulo}</p>

        {resumo && (
          <div className="stats-grid">
            <Link href="/fotos" className="stat-card stat-card--acao stat-card--destaque">
              <span className="stat-number">📸</span>
              <span className="stat-label">Enviar fotos de uma atividade</span>
              <span className="stat-cta">+ Enviar fotos</span>
            </Link>
            <Link href="/registros" className="stat-card stat-card--acao">
              <span className="stat-number">🗂️</span>
              <span className="stat-label">Registros do Aluno</span>
              <span className="stat-cta">+ Enviar tarefa/trabalho</span>
            </Link>
            <Link href="/alunos" className="stat-card">
              <span className="stat-number">{resumo.alunos}</span>
              <span className="stat-label">aluno(s) cadastrado(s)</span>
              <span className="stat-cta">+ Cadastrar mais um aluno</span>
            </Link>
            <div className="stat-card">
              <span className="stat-number">{resumo.turmasAtivas.length}</span>
              <span className="stat-label">turma(s) ativa(s)</span>
              <span className="stat-cta stat-cta--info">{resumo.turmasAtivas.join(", ")}</span>
            </div>
            <Link href="/revisao" className={`stat-card${resumo.pendentes > 0 ? " stat-card--alert" : ""}`}>
              <span className="stat-number">{resumo.pendentes}</span>
              <span className="stat-label">foto(s) aguardando revisão</span>
              <span className="stat-cta">{resumo.pendentes > 0 ? "Clique aqui para revisar →" : "🎉 Tudo em dia"}</span>
            </Link>
            <Link href="/galeria" className="stat-card">
              <span className="stat-number">🖼️</span>
              <span className="stat-label">Ver fotos organizadas</span>
              <span className="stat-cta">Ir para a Galeria →</span>
            </Link>
          </div>
        )}

        {semTurma && (
          <p className="empty-state">Você ainda não tem nenhuma turma liberada. Fale com o administrador do PhotoClass.</p>
        )}
      </section>
    </main>
  );
}

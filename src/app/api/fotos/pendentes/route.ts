import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, filtroTurmas, rota } from "@/lib/acesso";

/**
 * Revisão: fotos pendentes (todas as turmas permitidas ou ?turma=), quem já foi identificado
 * nas mesmas imagens e os alunos de cada turma envolvida (para a checklist).
 */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const turmaParam = new URL(req.url).searchParams.get("turma");
  if (turmaParam) exigirTurma(ctx, turmaParam);
  const filtroTurma = turmaParam ?? filtroTurmas(ctx);

  const pendentes = await db.foto.findMany({
    where: { pendente: true, turma: filtroTurma },
    select: {
      id: true, turma: true, atividade: true, grupoFotoId: true,
      driveFileId: true, drivePastaId: true, criadoEm: true,
    },
    orderBy: { criadoEm: "desc" },
  });

  const grupos = [...new Set(pendentes.map((p) => p.grupoFotoId).filter((g): g is string => Boolean(g)))];
  const identificados = grupos.length
    ? await db.foto.findMany({
        where: { grupoFotoId: { in: grupos }, pendente: false, alunoId: { not: null } },
        select: { grupoFotoId: true, alunoId: true, alunoNome: true },
      })
    : [];

  const jaIdentificados: Record<string, { id: string; nome: string }[]> = {};
  for (const f of identificados) {
    (jaIdentificados[f.grupoFotoId!] ??= []).push({ id: f.alunoId!, nome: f.alunoNome ?? "" });
  }

  // Turmas para o filtro: as que têm aluno cadastrado (igual ao app antigo).
  const alunos = await db.aluno.findMany({
    where: { turma: filtroTurmas(ctx) },
    select: { id: true, nome: true, turma: true },
    orderBy: { nome: "asc" },
  });
  const alunosPorTurma: Record<string, { id: string; nome: string }[]> = {};
  for (const a of alunos) (alunosPorTurma[a.turma] ??= []).push({ id: a.id, nome: a.nome });

  return NextResponse.json({ pendentes, jaIdentificados, alunosPorTurma });
});

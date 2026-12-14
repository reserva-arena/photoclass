import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, rota } from "@/lib/acesso";

/**
 * Galeria: dados leves de todas as fotos já identificadas da turma (sem as imagens; a tela
 * busca cada miniatura em /api/fotos/[id]/miniatura). Agrupar por mês/atividade/aluno é na tela.
 */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const turma = exigirTurma(ctx, new URL(req.url).searchParams.get("turma"));
  const [fotos, alunos] = await Promise.all([
    db.foto.findMany({
      where: { turma, pendente: false },
      select: { id: true, alunoId: true, alunoNome: true, atividade: true, driveViewLink: true, drivePastaId: true },
      orderBy: { criadoEm: "desc" },
    }),
    db.aluno.findMany({ where: { turma }, select: { id: true, nome: true, atualizadoEm: true }, orderBy: { nome: "asc" } }),
  ]);
  return NextResponse.json({ fotos, alunos });
});

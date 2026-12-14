import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, filtroTurmas, lerJson, rota } from "@/lib/acesso";
import { validarAluno, type CorpoAluno } from "@/lib/alunos";

/** Lista leve dos alunos (sem fotos pesadas). ?turma= filtra uma turma. */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const turma = new URL(req.url).searchParams.get("turma");
  if (turma) exigirTurma(ctx, turma);

  const alunos = await db.aluno.findMany({
    where: { turma: turma ?? filtroTurmas(ctx) },
    select: { id: true, nome: true, turma: true, totalFotos: true, atualizadoEm: true },
    orderBy: { criadoEm: "desc" },
  });
  return NextResponse.json({ alunos });
});

export const POST = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const dados = validarAluno(await lerJson<CorpoAluno>(req));
  exigirTurma(ctx, dados.turma);

  const aluno = await db.aluno.create({
    data: {
      nome: dados.nome,
      turma: dados.turma,
      segmento: dados.segmento,
      capa: dados.capa,
      totalFotos: dados.fotos.length,
      criadoPor: ctx.usuario.id,
      referencia: { create: { fotos: dados.fotos, fotosAprendidas: [] } },
    },
    select: { id: true },
  });
  return NextResponse.json({ ok: true, id: aluno.id });
});

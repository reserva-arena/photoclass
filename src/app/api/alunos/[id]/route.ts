import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, lerJson, rota } from "@/lib/acesso";
import { alunoPermitido, validarAluno } from "@/lib/alunos";

type Params = { params: Promise<{ id: string }> };

export const PUT = rota(async (req: Request, { params }: Params) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  await alunoPermitido(ctx, id);
  const dados = validarAluno(await lerJson(req));
  exigirTurma(ctx, dados.turma);

  await db.aluno.update({
    where: { id },
    data: {
      nome: dados.nome,
      turma: dados.turma,
      segmento: dados.segmento,
      capa: dados.capa,
      totalFotos: dados.fotos.length,
      referencia: {
        upsert: { create: { fotos: dados.fotos, fotosAprendidas: [] }, update: { fotos: dados.fotos } },
      },
    },
  });
  return NextResponse.json({ ok: true });
});

export const DELETE = rota(async (_req: Request, { params }: Params) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  await alunoPermitido(ctx, id);
  await db.aluno.delete({ where: { id } }); // a referência sai junto (cascade)
  return NextResponse.json({ ok: true });
});

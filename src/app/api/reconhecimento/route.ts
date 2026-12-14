import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, rota } from "@/lib/acesso";

/** Alunos da turma com todas as fotos de referência (cadastradas + aprendidas), para o reconhecimento facial. */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const turma = exigirTurma(ctx, new URL(req.url).searchParams.get("turma"));
  const alunos = await db.aluno.findMany({
    where: { turma },
    select: { id: true, nome: true, referencia: { select: { fotos: true, fotosAprendidas: true } } },
    orderBy: { nome: "asc" },
  });
  return NextResponse.json({
    alunos: alunos.map((a) => ({
      id: a.id,
      nome: a.nome,
      fotos: [...(a.referencia?.fotos ?? []), ...(a.referencia?.fotosAprendidas ?? [])],
    })),
  });
});

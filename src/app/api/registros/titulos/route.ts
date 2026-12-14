import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, rota } from "@/lib/acesso";

/** Títulos já usados para o aluno (para "Continuar um já existente"), mais recentes primeiro. */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const busca = new URL(req.url).searchParams;
  const turma = exigirTurma(ctx, busca.get("turma"));
  const alunoId = busca.get("alunoId") ?? "";
  const grupos = await db.registro.groupBy({
    by: ["titulo", "drivePastaId"],
    where: { turma, alunoId },
    _max: { criadoEm: true },
    orderBy: { _max: { criadoEm: "desc" } },
    take: 30,
  });
  const vistos = new Set<string>();
  const titulos = grupos
    .filter((g) => (vistos.has(g.titulo) ? false : (vistos.add(g.titulo), true)))
    .map((g) => ({ titulo: g.titulo, pastaId: g.drivePastaId }));
  return NextResponse.json({ titulos });
});

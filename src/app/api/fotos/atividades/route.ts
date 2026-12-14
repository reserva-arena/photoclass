import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, exigirTurma, rota } from "@/lib/acesso";

/** Atividades mais recentes da turma (para "Continuar uma atividade"). */
export const GET = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const turma = exigirTurma(ctx, new URL(req.url).searchParams.get("turma"));
  const grupos = await db.foto.groupBy({
    by: ["atividade"],
    where: { turma, atividade: { not: null } },
    _max: { criadoEm: true },
    orderBy: { _max: { criadoEm: "desc" } },
    take: 20,
  });
  return NextResponse.json({ atividades: grupos.map((g) => g.atividade).filter(Boolean) });
});

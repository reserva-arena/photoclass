import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, rota } from "@/lib/acesso";
import { alunoPermitido } from "@/lib/alunos";

/** Fotos de referência cadastradas (para a edição do aluno). */
export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  await alunoPermitido(ctx, id);
  const ref = await db.alunoReferencia.findUnique({ where: { alunoId: id }, select: { fotos: true } });
  return NextResponse.json({ fotos: ref?.fotos ?? [] });
});

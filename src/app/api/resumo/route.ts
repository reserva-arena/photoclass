import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, filtroTurmas, rota } from "@/lib/acesso";

/** Painel: total de alunos, turmas com aluno e fotos pendentes (já filtrado pelas turmas permitidas). */
export const GET = rota(async () => {
  const ctx = await exigirLogin();
  if (ctx.turmas !== null && ctx.turmas.length === 0) {
    return NextResponse.json({ alunos: 0, turmasAtivas: [], pendentes: 0 });
  }
  const filtro = filtroTurmas(ctx);
  const [alunos, turmas, pendentes] = await Promise.all([
    db.aluno.count({ where: { turma: filtro } }),
    db.aluno.groupBy({ by: ["turma"], where: { turma: filtro } }),
    db.foto.count({ where: { pendente: true, turma: filtro } }),
  ]);
  return NextResponse.json({ alunos, turmasAtivas: turmas.map((t) => t.turma).sort(), pendentes });
});

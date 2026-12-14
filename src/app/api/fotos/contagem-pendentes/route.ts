import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, filtroTurmas, rota } from "@/lib/acesso";

export const GET = rota(async () => {
  const ctx = await exigirLogin();
  if (ctx.turmas !== null && ctx.turmas.length === 0) return NextResponse.json({ pendentes: 0 });
  const pendentes = await db.foto.count({ where: { pendente: true, turma: filtroTurmas(ctx) } });
  return NextResponse.json({ pendentes });
});

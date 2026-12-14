import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirAdmin, lerJson, rota } from "@/lib/acesso";
import { turmaExiste } from "@/lib/turmas";
import { SENHA_INICIAL, gerarHash } from "@/lib/senha";

export const GET = rota(async () => {
  await exigirAdmin();
  const professoras = await db.usuario.findMany({
    where: { papel: "professora" },
    select: { id: true, email: true, turmas: true, senhaTemporaria: true, ultimoAcesso: true },
    orderBy: { criadoEm: "desc" },
  });
  return NextResponse.json({ professoras });
});

/** Cria o login da professora (senha inicial, troca obrigatória) ou atualiza as turmas dela. */
export const POST = rota(async (req: Request) => {
  await exigirAdmin();
  const corpo = await lerJson<{ email?: string; turmas?: unknown[] }>(req);
  const email = String(corpo.email ?? "").trim().toLowerCase();
  const turmas = Array.isArray(corpo.turmas) ? [...new Set(corpo.turmas.map(String))] : [];

  if (!email) throw new ErroHttp(400, "Informe o e-mail da professora.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroHttp(400, "E-mail inválido.");
  if (turmas.length === 0) throw new ErroHttp(400, "Marque ao menos uma turma.");
  if (turmas.some((t) => !turmaExiste(t))) throw new ErroHttp(400, "Turma inválida.");

  const existente = await db.usuario.findUnique({ where: { email } });
  if (existente?.papel === "admin") throw new ErroHttp(400, "Esse e-mail é de um admin (já vê todas as turmas).");

  if (existente) {
    await db.usuario.update({ where: { email }, data: { turmas, ativo: true } });
    return NextResponse.json({ ok: true, criada: false });
  }
  await db.usuario.create({
    data: { email, turmas, papel: "professora", senhaTemporaria: true, senhaHash: await gerarHash(SENHA_INICIAL) },
  });
  return NextResponse.json({ ok: true, criada: true, senhaInicial: SENHA_INICIAL });
});

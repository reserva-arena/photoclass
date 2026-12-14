import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirAdmin, rota } from "@/lib/acesso";
import { SENHA_INICIAL, gerarHash } from "@/lib/senha";

/** Esqueceu a senha: volta para a senha inicial, com troca obrigatória no próximo acesso. */
export const POST = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await exigirAdmin();
  const { id } = await params;
  const usuario = await db.usuario.findUnique({ where: { id } });
  if (!usuario || usuario.papel !== "professora") throw new ErroHttp(404, "Professora não encontrada.");
  await db.usuario.update({
    where: { id },
    data: { senhaHash: await gerarHash(SENHA_INICIAL), senhaTemporaria: true },
  });
  await db.sessao.deleteMany({ where: { usuarioId: id } });
  return NextResponse.json({ ok: true, senhaInicial: SENHA_INICIAL });
});

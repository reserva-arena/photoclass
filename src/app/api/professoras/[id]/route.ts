import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirAdmin, rota } from "@/lib/acesso";

/** Remove o acesso da professora (o login é apagado; para voltar, é só liberar de novo). */
export const DELETE = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  await exigirAdmin();
  const { id } = await params;
  const usuario = await db.usuario.findUnique({ where: { id } });
  if (!usuario || usuario.papel !== "professora") throw new ErroHttp(404, "Professora não encontrada.");
  await db.usuario.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});

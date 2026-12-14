import { db } from "@/lib/db";
import { exigirLogin, podeTurma, rota } from "@/lib/acesso";
import { respostaImagem } from "@/lib/imagem";

export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  const foto = await db.foto.findUnique({ where: { id }, select: { turma: true, miniatura: true } });
  if (!foto || !podeTurma(ctx, foto.turma)) return new Response("Não encontrada", { status: 404 });
  return respostaImagem(foto.miniatura);
});

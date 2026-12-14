import { db } from "@/lib/db";
import { exigirLogin, podeTurma, rota } from "@/lib/acesso";
import { respostaImagem } from "@/lib/imagem";

/** Capa pequena do aluno. A tela usa ?v=<totalFotos/edição> para não ficar presa em cache depois de editar. */
export const GET = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  const aluno = await db.aluno.findUnique({ where: { id }, select: { turma: true, capa: true } });
  if (!aluno || !podeTurma(ctx, aluno.turma)) return new Response("Não encontrado", { status: 404 });
  return respostaImagem(aluno.capa);
});

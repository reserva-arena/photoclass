import { db } from "./db";
import { ErroHttp, exigirTurma, type Contexto } from "./acesso";

/** Foto existente e de uma turma que o usuário pode ver. */
export async function fotoPermitida(ctx: Contexto, id: string) {
  const foto = await db.foto.findUnique({ where: { id } });
  if (!foto) throw new ErroHttp(404, "Foto não encontrada (talvez já tenha sido resolvida).");
  exigirTurma(ctx, foto.turma);
  return foto;
}

/** Aluno da turma informada (evita marcar foto com aluno de outra turma). */
export async function alunoDaTurma(alunoId: string, turma: string) {
  const aluno = await db.aluno.findUnique({ where: { id: alunoId }, select: { id: true, nome: true, turma: true } });
  if (!aluno || aluno.turma !== turma) throw new ErroHttp(400, "Aluno não pertence a essa turma.");
  return aluno;
}

export function textoOpcional(valor: unknown, max = 500): string | null {
  if (valor === null || valor === undefined || valor === "") return null;
  return String(valor).slice(0, max);
}

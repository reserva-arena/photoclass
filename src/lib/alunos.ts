import { db } from "./db";
import { ErroHttp, exigirTurma, type Contexto } from "./acesso";
import { segmentoDaTurma, turmaExiste } from "./turmas";
import { dataUrlParaBytes, validarDataUrl } from "./imagem";

export type CorpoAluno = { nome?: string; turma?: string; fotos?: unknown[]; capa?: string };

/** Confere os dados enviados pela tela Alunos (cadastro e edição). */
export function validarAluno(corpo: CorpoAluno) {
  const nome = String(corpo.nome ?? "").trim();
  const turma = String(corpo.turma ?? "").trim();
  const fotos = Array.isArray(corpo.fotos) ? corpo.fotos.slice(0, 3) : [];
  if (!nome || !turma || fotos.length === 0) {
    throw new ErroHttp(400, "Preencha nome, turma e ao menos a primeira foto de referência.");
  }
  if (!turmaExiste(turma)) throw new ErroHttp(400, "Turma inválida.");
  return {
    nome,
    turma,
    segmento: segmentoDaTurma(turma) ?? "desconhecido",
    fotos: fotos.map((f) => validarDataUrl(f, 600_000)),
    capa: dataUrlParaBytes(corpo.capa, 60_000),
  };
}

/** Aluno existente e de uma turma que o usuário pode ver. */
export async function alunoPermitido(ctx: Contexto, id: string) {
  const aluno = await db.aluno.findUnique({ where: { id }, select: { id: true, nome: true, turma: true } });
  if (!aluno) throw new ErroHttp(404, "Aluno não encontrado.");
  exigirTurma(ctx, aluno.turma);
  return aluno;
}

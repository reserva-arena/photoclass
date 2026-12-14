import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirAdmin, lerJson, rota } from "@/lib/acesso";
import { turmaExiste } from "@/lib/turmas";

/** Apaga do banco todos os alunos e fotos de uma turma de teste (a pasta do Drive é apagada pela tela). */
export const POST = rota(async (req: Request) => {
  await exigirAdmin();
  const { turma, confirmacao } = await lerJson<{ turma?: string; confirmacao?: string }>(req);
  if (!turma || !turmaExiste(turma)) throw new ErroHttp(400, "Turma inválida.");
  if (confirmacao !== turma) throw new ErroHttp(400, "A confirmação não bate com o nome da turma.");

  const [fotos, registros, alunos] = await db.$transaction([
    db.foto.deleteMany({ where: { turma } }),
    db.registro.deleteMany({ where: { turma } }),
    db.aluno.deleteMany({ where: { turma } }),
    // A pasta da turma foi apagada no Drive: esquece o ID antigo (senão o próximo envio dá "File not found").
    db.pastaTurma.deleteMany({ where: { turma } }),
  ]);
  return NextResponse.json({ ok: true, fotos: fotos.count, registros: registros.count, alunos: alunos.count });
});

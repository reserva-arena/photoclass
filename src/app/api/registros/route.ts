import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirLogin, exigirTurma, lerJson, rota } from "@/lib/acesso";
import { alunoDaTurma, textoOpcional } from "@/lib/fotos";

type Corpo = {
  turma?: string; alunoId?: string; titulo?: string; nomeArquivo?: string; tipo?: string;
  driveFileId?: string; driveViewLink?: string; drivePastaId?: string;
};

/** Registra um arquivo já enviado ao Drive nos Registros do Aluno. */
export const POST = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const corpo = await lerJson<Corpo>(req);
  const turma = exigirTurma(ctx, corpo.turma);
  const aluno = await alunoDaTurma(String(corpo.alunoId ?? ""), turma);
  const titulo = String(corpo.titulo ?? "").trim().slice(0, 200);
  if (!titulo || !corpo.driveFileId || !corpo.drivePastaId) throw new ErroHttp(400, "Dados do envio incompletos.");

  await db.registro.create({
    data: {
      turma,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      titulo,
      nomeArquivo: String(corpo.nomeArquivo ?? "arquivo").slice(0, 300),
      tipo: String(corpo.tipo || "desconhecido").slice(0, 100),
      driveFileId: String(corpo.driveFileId),
      driveViewLink: textoOpcional(corpo.driveViewLink),
      drivePastaId: String(corpo.drivePastaId),
      criadoPor: ctx.usuario.id,
    },
  });
  return NextResponse.json({ ok: true });
});

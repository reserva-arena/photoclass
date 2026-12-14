import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirLogin, exigirTurma, lerJson, rota } from "@/lib/acesso";
import { bytesParaDataUrl, dataUrlParaBytes } from "@/lib/imagem";
import { alunoDaTurma, textoOpcional } from "@/lib/fotos";
import { aprenderComFoto } from "@/lib/aprendizado";

type Corpo = {
  turma?: string;
  atividade?: string;
  alunoId?: string | null;
  miniatura?: string;
  driveFileId?: string;
  driveViewLink?: string;
  drivePastaId?: string;
  grupoFotoId?: string;
  aprender?: boolean;
};

/** Registra uma foto já enviada ao Drive (uma linha por aluno; sem aluno = pendente). */
export const POST = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const corpo = await lerJson<Corpo>(req);
  const turma = exigirTurma(ctx, corpo.turma);
  const aluno = corpo.alunoId ? await alunoDaTurma(String(corpo.alunoId), turma) : null;
  const miniatura = dataUrlParaBytes(corpo.miniatura, 300_000);
  if (!corpo.driveFileId) throw new ErroHttp(400, "Foto sem arquivo no Drive.");

  const foto = await db.foto.create({
    data: {
      turma,
      atividade: textoOpcional(corpo.atividade, 200),
      alunoId: aluno?.id ?? null,
      alunoNome: aluno?.nome ?? null,
      pendente: !aluno,
      miniatura,
      driveFileId: textoOpcional(corpo.driveFileId),
      driveViewLink: textoOpcional(corpo.driveViewLink),
      drivePastaId: textoOpcional(corpo.drivePastaId),
      grupoFotoId: textoOpcional(corpo.grupoFotoId, 100),
      criadoPor: ctx.usuario.id,
    },
    select: { id: true },
  });

  // Só quando a professora escolheu o aluno manualmente e sem ambiguidade (decidido na tela).
  if (aluno && corpo.aprender) {
    await aprenderComFoto(aluno.id, bytesParaDataUrl(miniatura)!).catch((e) => console.error("Aprendizado:", e));
  }
  return NextResponse.json({ ok: true, id: foto.id });
});

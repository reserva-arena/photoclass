import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, lerJson, rota } from "@/lib/acesso";
import { alunoDaTurma, fotoPermitida, textoOpcional } from "@/lib/fotos";

/**
 * Revisão: mais alunos marcados do que rostos pendentes na imagem. Cria uma nova linha
 * (já identificada) a partir desta foto, apontando para a cópia feita no Drive.
 */
export const POST = rota(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  const origem = await fotoPermitida(ctx, id);
  const corpo = await lerJson<{ alunoId?: string; driveFileId?: string; driveViewLink?: string; drivePastaId?: string }>(req);
  const aluno = await alunoDaTurma(String(corpo.alunoId ?? ""), origem.turma);

  const nova = await db.foto.create({
    data: {
      turma: origem.turma,
      atividade: origem.atividade,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      pendente: false,
      miniatura: origem.miniatura,
      driveFileId: textoOpcional(corpo.driveFileId),
      driveViewLink: textoOpcional(corpo.driveViewLink),
      drivePastaId: textoOpcional(corpo.drivePastaId),
      grupoFotoId: origem.grupoFotoId,
      criadoPor: origem.criadoPor,
    },
    select: { id: true },
  });
  return NextResponse.json({ ok: true, id: nova.id });
});

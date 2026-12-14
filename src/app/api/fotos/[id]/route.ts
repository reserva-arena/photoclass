import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirLogin, lerJson, rota } from "@/lib/acesso";
import { bytesParaDataUrl } from "@/lib/imagem";
import { alunoDaTurma, fotoPermitida, textoOpcional } from "@/lib/fotos";
import { aprenderComFoto } from "@/lib/aprendizado";

type Params = { params: Promise<{ id: string }> };

/** Identifica uma foto pendente (Revisão): passa a ser do aluno escolhido. */
export const PATCH = rota(async (req: Request, { params }: Params) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  const foto = await fotoPermitida(ctx, id);
  const corpo = await lerJson<{ alunoId?: string; drivePastaId?: string; aprender?: boolean }>(req);
  const aluno = await alunoDaTurma(String(corpo.alunoId ?? ""), foto.turma);

  await db.foto.update({
    where: { id },
    data: {
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      pendente: false,
      ...(corpo.drivePastaId ? { drivePastaId: textoOpcional(corpo.drivePastaId) } : {}),
    },
  });
  if (corpo.aprender && foto.miniatura) {
    await aprenderComFoto(aluno.id, bytesParaDataUrl(foto.miniatura)!).catch((e) => console.error("Aprendizado:", e));
  }
  return NextResponse.json({ ok: true });
});

export const DELETE = rota(async (_req: Request, { params }: Params) => {
  const ctx = await exigirLogin();
  const { id } = await params;
  await fotoPermitida(ctx, id);
  await db.foto.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});

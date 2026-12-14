import { db } from "./db";

// Aprendizado incremental: quando a professora confirma manualmente, e SEM ambiguidade
// (uma foto com uma pessoa só), que a foto é de um aluno, ela vira referência extra dele.
// Nunca a partir de reconhecimento automático aceito sem revisão, nem de foto de grupo.

export const MAX_FOTOS_APRENDIDAS = 5;

export async function aprenderComFoto(alunoId: string, fotoDataUrl: string) {
  const ref = await db.alunoReferencia.findUnique({ where: { alunoId }, select: { fotosAprendidas: true } });
  if (!ref) return; // aluno sem fotos de referência cadastradas ainda
  const novaLista = [...ref.fotosAprendidas, fotoDataUrl].slice(-MAX_FOTOS_APRENDIDAS);
  await db.alunoReferencia.update({ where: { alunoId }, data: { fotosAprendidas: novaLista } });
}

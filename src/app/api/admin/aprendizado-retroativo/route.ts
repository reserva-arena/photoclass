import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { exigirAdmin, rota } from "@/lib/acesso";
import { bytesParaDataUrl } from "@/lib/imagem";
import { aprenderComFoto } from "@/lib/aprendizado";

// Passa pelas fotos já confirmadas e, só nas imagens com exatamente 1 pessoa confirmada
// (mesmo grupoFotoId), guarda a miniatura como referência extra do aluno.
// Fotos antigas sem grupoFotoId são puladas (não dá pra saber se eram de grupo).
export const maxDuration = 300;

export const POST = rota(async () => {
  await exigirAdmin();
  const grupos = await db.foto.groupBy({
    by: ["grupoFotoId"],
    where: { pendente: false, alunoId: { not: null }, grupoFotoId: { not: null } },
    _count: { _all: true },
  });
  const semAmbiguidade = grupos.filter((g) => g._count._all === 1).map((g) => g.grupoFotoId!);

  let processadas = 0;
  for (let i = 0; i < semAmbiguidade.length; i += 100) {
    const fotos = await db.foto.findMany({
      where: { grupoFotoId: { in: semAmbiguidade.slice(i, i + 100) }, pendente: false, alunoId: { not: null } },
      select: { alunoId: true, miniatura: true },
    });
    for (const f of fotos) {
      const dataUrl = bytesParaDataUrl(f.miniatura);
      if (!f.alunoId || !dataUrl) continue;
      await aprenderComFoto(f.alunoId, dataUrl);
      processadas++;
    }
  }
  return NextResponse.json({ ok: true, processadas, imagens: grupos.length });
});

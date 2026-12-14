import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirAdmin, exigirLogin, exigirTurma, lerJson, rota } from "@/lib/acesso";

// Por que existe: para achar a pasta de uma turma, o Drive exige acesso à pasta RAIZ do
// segmento, e a professora só tem acesso à pasta da própria turma. Quando o admin libera a
// turma (com acesso à raiz), o ID da pasta é guardado aqui, e a professora lê daqui.

/** ?turma= devolve { pastaId } dessa turma. Sem turma (só admin): todas. */
export const GET = rota(async (req: Request) => {
  const turma = new URL(req.url).searchParams.get("turma");
  if (!turma) {
    await exigirAdmin();
    const pastas = await db.pastaTurma.findMany({ select: { turma: true, pastaId: true } });
    return NextResponse.json({ pastas });
  }
  const ctx = await exigirLogin();
  exigirTurma(ctx, turma);
  const pasta = await db.pastaTurma.findUnique({ where: { turma } });
  return NextResponse.json({ pastaId: pasta?.pastaId ?? null });
});

export const PUT = rota(async (req: Request) => {
  const ctx = await exigirLogin();
  const corpo = await lerJson<{ turma?: string; pastaId?: string }>(req);
  const turma = exigirTurma(ctx, corpo.turma);
  const pastaId = String(corpo.pastaId ?? "").trim();
  if (!/^[\w-]{10,200}$/.test(pastaId)) throw new ErroHttp(400, "ID de pasta inválido.");
  await db.pastaTurma.upsert({ where: { turma }, create: { turma, pastaId }, update: { pastaId } });
  return NextResponse.json({ ok: true });
});

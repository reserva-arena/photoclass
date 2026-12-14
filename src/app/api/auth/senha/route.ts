import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ErroHttp, exigirLogin, lerJson, rota } from "@/lib/acesso";
import { SENHA_INICIAL, SENHA_MINIMA, conferirSenha, gerarHash } from "@/lib/senha";
import { fecharOutrasSessoes } from "@/lib/sessao";

/** Troca a própria senha. Com senha temporária, não pede a senha atual (acabou de entrar com ela). */
export const POST = rota(async (req: Request) => {
  const ctx = await exigirLogin({ permitirSenhaTemporaria: true });
  const corpo = await lerJson<{ atual?: string; nova?: string; confirmar?: string }>(req);
  const nova = String(corpo.nova ?? "");

  if (nova.length < SENHA_MINIMA) throw new ErroHttp(400, `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  if (nova !== String(corpo.confirmar ?? "")) throw new ErroHttp(400, "As senhas digitadas não são iguais.");
  if (nova === SENHA_INICIAL) throw new ErroHttp(400, "Escolha uma senha diferente da senha inicial.");

  if (!ctx.usuario.senhaTemporaria && !(await conferirSenha(String(corpo.atual ?? ""), ctx.usuario.senhaHash))) {
    throw new ErroHttp(400, "A senha atual não confere.");
  }

  await db.usuario.update({
    where: { id: ctx.usuario.id },
    data: { senhaHash: await gerarHash(nova), senhaTemporaria: false },
  });
  await fecharOutrasSessoes(ctx.usuario.id);
  return NextResponse.json({ ok: true });
});

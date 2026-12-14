import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { lerJson, rota } from "@/lib/acesso";
import { bloqueado, limparErros, registrarErro } from "@/lib/limite";
import { conferirSenha } from "@/lib/senha";
import { abrirSessao } from "@/lib/sessao";
import { ipDaRequisicao } from "@/lib/seguranca";

// Mesma mensagem para e-mail inexistente e senha errada: não revela quem tem cadastro.
const NAO_CONFERE = "E-mail ou senha incorretos.";

export const POST = rota(async (req: Request) => {
  const corpo = await lerJson<{ email?: string; senha?: string }>(req);
  const email = String(corpo.email ?? "").trim().toLowerCase();
  const senha = String(corpo.senha ?? "");
  if (!email || !senha) return NextResponse.json({ erro: "Preencha e-mail e senha." }, { status: 400 });

  const ip = ipDaRequisicao(req.headers);
  if (await bloqueado(email, ip)) {
    return NextResponse.json({ erro: "Muitas tentativas. Aguarde 15 minutos e tente de novo." }, { status: 429 });
  }

  const usuario = await db.usuario.findUnique({ where: { email } });
  if (!usuario || !usuario.ativo || !(await conferirSenha(senha, usuario.senhaHash))) {
    await registrarErro(email, ip);
    return NextResponse.json({ erro: NAO_CONFERE }, { status: 401 });
  }

  await limparErros(email);
  await abrirSessao(usuario.id);
  return NextResponse.json({ ok: true, senhaTemporaria: usuario.senhaTemporaria });
});

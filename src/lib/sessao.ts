import { cookies } from "next/headers";
import { db } from "./db";
import { sha256, tokenAleatorio } from "./seguranca";

export const COOKIE_SESSAO = "pc_sessao";
const DURACAO_DIAS = 30;

/** Cria a sessão no banco e grava o cookie. */
export async function abrirSessao(usuarioId: string) {
  const token = tokenAleatorio();
  const expiraEm = new Date(Date.now() + DURACAO_DIAS * 24 * 60 * 60 * 1000);

  await db.sessao.create({ data: { tokenHash: sha256(token), usuarioId, expiraEm } });
  await db.usuario.update({ where: { id: usuarioId }, data: { ultimoAcesso: new Date() } });

  const jar = await cookies();
  jar.set(COOKIE_SESSAO, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiraEm,
  });
}

/** Usuário logado, ou null. Sessão vencida ou usuário inativo contam como deslogado. */
export async function usuarioLogado() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  const sessao = await db.sessao.findUnique({
    where: { tokenHash: sha256(token) },
    include: { usuario: true },
  });
  if (!sessao || sessao.expiraEm < new Date() || !sessao.usuario.ativo) return null;
  return sessao.usuario;
}

export async function fecharSessao() {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await db.sessao.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(COOKIE_SESSAO);
}

/** Encerra as outras sessões do usuário (depois de trocar a senha). */
export async function fecharOutrasSessoes(usuarioId: string) {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  await db.sessao.deleteMany({
    where: { usuarioId, ...(token ? { tokenHash: { not: sha256(token) } } : {}) },
  });
}

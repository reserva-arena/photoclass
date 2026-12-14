import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Usuario } from "@prisma/client";
import { usuarioLogado } from "./sessao";

export const COOKIE_VISAO = "pc_visao";

export type Contexto = {
  usuario: Usuario;
  /** A conta é admin (independe da visão escolhida). */
  ehAdmin: boolean;
  /** Admin com a visão de Admin ativa (vê o menu Professoras). */
  modoAdmin: boolean;
  /** null = todas as turmas (admin). [] = nenhuma turma liberada ainda. */
  turmas: string[] | null;
};

/** Erro com status HTTP, transformado em JSON por rota(). */
export class ErroHttp extends Error {
  constructor(
    public status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export async function contexto(): Promise<Contexto | null> {
  const usuario = await usuarioLogado();
  if (!usuario) return null;
  const ehAdmin = usuario.papel === "admin";
  const visao = (await cookies()).get(COOKIE_VISAO)?.value;
  return {
    usuario,
    ehAdmin,
    modoAdmin: ehAdmin && visao !== "professora",
    // A visão "professora" do admin só esconde o menu Professoras (igual ao app antigo).
    turmas: ehAdmin ? null : usuario.turmas,
  };
}

/** Exige login (e senha já trocada, salvo quando permitido). */
export async function exigirLogin(opcoes: { permitirSenhaTemporaria?: boolean } = {}): Promise<Contexto> {
  const ctx = await contexto();
  if (!ctx) throw new ErroHttp(401, "Sua sessão expirou. Entre de novo.");
  if (ctx.usuario.senhaTemporaria && !opcoes.permitirSenhaTemporaria) {
    throw new ErroHttp(403, "Defina sua senha antes de continuar.");
  }
  return ctx;
}

export async function exigirAdmin(): Promise<Contexto> {
  const ctx = await exigirLogin();
  if (!ctx.ehAdmin) throw new ErroHttp(403, "Só a administração pode fazer isso.");
  return ctx;
}

export function podeTurma(ctx: Contexto, turma: string): boolean {
  return ctx.turmas === null || ctx.turmas.includes(turma);
}

export function exigirTurma(ctx: Contexto, turma: string | null | undefined): string {
  if (!turma) throw new ErroHttp(400, "Informe a turma.");
  if (!podeTurma(ctx, turma)) throw new ErroHttp(403, "Você não tem permissão para essa turma.");
  return turma;
}

/** Filtro Prisma de turma conforme as permissões (undefined = sem filtro). */
export function filtroTurmas(ctx: Contexto) {
  return ctx.turmas === null ? undefined : { in: ctx.turmas };
}

/** Envolve um handler de rota: ErroHttp vira { erro } com o status certo. */
export function rota<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (erro) {
      if (erro instanceof ErroHttp) {
        return NextResponse.json({ erro: erro.message }, { status: erro.status });
      }
      console.error(erro);
      return NextResponse.json({ erro: "Erro inesperado no servidor. Tente de novo." }, { status: 500 });
    }
  };
}

export async function lerJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ErroHttp(400, "Requisição inválida.");
  }
}

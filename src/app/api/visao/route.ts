import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { COOKIE_VISAO, exigirAdmin, rota } from "@/lib/acesso";

/** Admin alterna entre a visão de Admin e a de Professora (só muda o menu). */
export const POST = rota(async () => {
  const ctx = await exigirAdmin();
  const jar = await cookies();
  if (ctx.modoAdmin) jar.set(COOKIE_VISAO, "professora", { httpOnly: true, sameSite: "lax", path: "/" });
  else jar.delete(COOKIE_VISAO);
  return NextResponse.json({ ok: true });
});

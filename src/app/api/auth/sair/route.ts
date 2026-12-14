import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { fecharSessao } from "@/lib/sessao";
import { COOKIE_VISAO } from "@/lib/acesso";

export async function POST() {
  await fecharSessao();
  (await cookies()).delete(COOKIE_VISAO);
  return NextResponse.json({ ok: true });
}

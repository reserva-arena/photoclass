"use client";

/** Chama uma rota /api do próprio app. Em erro, lança Error com a mensagem do servidor. */
export async function api<T = Record<string, unknown>>(
  url: string,
  opcoes: { method?: string; body?: unknown } = {},
): Promise<T> {
  const resposta = await fetch(url, {
    method: opcoes.method ?? (opcoes.body === undefined ? "GET" : "POST"),
    headers: opcoes.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body),
    cache: "no-store",
  });
  let dados: Record<string, unknown> = {};
  try {
    dados = await resposta.json();
  } catch {
    /* resposta sem JSON */
  }
  if (resposta.status === 401) {
    window.location.href = "/";
    throw new Error("Sua sessão expirou. Entre de novo.");
  }
  if (!resposta.ok) throw new Error(String(dados.erro ?? `Erro ${resposta.status}`));
  return dados as T;
}

export function mensagemDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

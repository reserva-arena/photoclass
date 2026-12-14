import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function sha256(texto: string): string {
  return createHash("sha256").update(texto).digest("hex");
}

export function tokenAleatorio(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Comparação em tempo constante (não vaza, pelo tempo, quantos caracteres batem). */
export function iguaisSeguro(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) {
    timingSafeEqual(ba, ba);
    return false;
  }
  return timingSafeEqual(ba, bb);
}

/** Primeiro IP do x-forwarded-for (a Vercel preenche). */
export function ipDaRequisicao(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "desconhecido";
}

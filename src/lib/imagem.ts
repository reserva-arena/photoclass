import { ErroHttp } from "./acesso";

const TIPOS = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Converte "data:image/jpeg;base64,..." em bytes. Recusa o que não for imagem ou for grande demais. */
export function dataUrlParaBytes(dataUrl: unknown, maxBytes = 1_500_000): Uint8Array<ArrayBuffer> {
  if (typeof dataUrl !== "string") throw new ErroHttp(400, "Imagem inválida.");
  const m = dataUrl.match(/^data:([\w/+.-]+);base64,(.+)$/);
  if (!m || !TIPOS.has(m[1])) throw new ErroHttp(400, "Imagem inválida.");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length === 0 || bytes.length > maxBytes) throw new ErroHttp(400, "Imagem grande demais.");
  return new Uint8Array(bytes);
}

/** Valida um data URL de imagem e o devolve (para guardar como texto). */
export function validarDataUrl(dataUrl: unknown, maxBytes = 1_500_000): string {
  dataUrlParaBytes(dataUrl, maxBytes);
  return dataUrl as string;
}

export function bytesParaDataUrl(bytes: Uint8Array | null | undefined): string | null {
  if (!bytes || bytes.length === 0) return null;
  return `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Resposta de imagem. As miniaturas nunca mudam de conteúdo para o mesmo id (exceto a capa, ver ?v=). */
export function respostaImagem(bytes: Uint8Array | null | undefined): Response {
  if (!bytes || bytes.length === 0) return new Response("Sem imagem", { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}

"use client";

export function arquivoParaDataUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result as string);
    leitor.onerror = reject;
    leitor.readAsDataURL(arquivo);
  });
}

export function carregarImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function desenhar(img: HTMLImageElement, maxDim: number) {
  let { width, height } = img;
  if (width > height && width > maxDim) {
    height = Math.round(height * (maxDim / width));
    width = maxDim;
  } else if (height > maxDim) {
    width = Math.round(width * (maxDim / height));
    height = maxDim;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  return canvas;
}

/** Reduz para no máximo maxDim px e devolve data URL JPEG. */
export function redimensionar(img: HTMLImageElement, maxDim = 480, qualidade = 0.7): string {
  return desenhar(img, maxDim).toDataURL("image/jpeg", qualidade);
}

export async function redimensionarDataUrl(dataUrl: string, maxDim: number, qualidade: number) {
  return redimensionar(await carregarImagem(dataUrl), maxDim, qualidade);
}

export async function arquivoParaDataUrlReduzido(arquivo: Blob, maxDim = 640, qualidade = 0.8) {
  return redimensionarDataUrl(await arquivoParaDataUrl(arquivo), maxDim, qualidade);
}

/** Versão boa (não a miniatura) para enviar ao Drive: até 1600px, ~500KB. */
export function comprimirParaEnvio(img: HTMLImageElement, maxDim = 1600, qualidade = 0.85): Promise<Blob> {
  const canvas = desenhar(img, maxDim);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Não foi possível comprimir a foto."))), "image/jpeg", qualidade),
  );
}

/** "Impressão digital" do conteúdo, para achar fotos repetidas com nomes diferentes. */
export async function hashArquivo(arquivo: Blob): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await arquivo.arrayBuffer());
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function removerDuplicatas<T extends Blob>(arquivos: T[]) {
  const vistos = new Set<string>();
  const unicos: T[] = [];
  let duplicadas = 0;
  for (const arquivo of arquivos) {
    const hash = await hashArquivo(arquivo);
    if (vistos.has(hash)) {
      duplicadas++;
      continue;
    }
    vistos.add(hash);
    unicos.push(arquivo);
  }
  return { unicos, duplicadas };
}

"use client";

// A atividade é guardada como "AAAA-MM-DD - Nome" (o prefixo de data ordena por mais recente).

export function separarDataEAtividade(atividade: string) {
  const m = atividade.match(/^(\d{4})-(\d{2})-(\d{2}) - (.+)$/);
  if (!m) return { dataFormatada: "", nome: atividade };
  return { dataFormatada: `${m[3]}/${m[2]}/${m[1]}`, nome: m[4] };
}

export function chaveDoMes(atividade: string | null | undefined) {
  const m = (atividade ?? "").match(/^(\d{4})-(\d{2})-\d{2}/);
  return m ? `${m[1]}-${m[2]}` : "Sem data";
}

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function nomeDoMes(chave: string) {
  const [ano, mes] = chave.split("-");
  if (!mes) return chave;
  return `${NOMES_MES[parseInt(mes, 10) - 1]} ${ano}`;
}

/** Data de hoje (AAAA-MM-DD) no fuso do aparelho. */
export function hojeIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Abre uma imagem ampliada por cima da tela (clique fecha). */
export function abrirLightbox(src: string) {
  const overlay = document.createElement("div");
  overlay.className = "lightbox-overlay";
  const img = document.createElement("img");
  img.src = src;
  img.alt = "Foto ampliada";
  overlay.appendChild(img);
  overlay.addEventListener("click", () => overlay.remove());
  document.body.appendChild(overlay);
}

export const miniaturaUrl = (fotoId: string) => `/api/fotos/${encodeURIComponent(fotoId)}/miniatura`;
export const capaUrl = (alunoId: string, versao?: string | number) =>
  `/api/alunos/${encodeURIComponent(alunoId)}/capa${versao !== undefined ? `?v=${encodeURIComponent(String(versao))}` : ""}`;

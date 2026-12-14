// Configuração do Google Drive, onde ficam as fotos (valores públicos: rodam no navegador).
//
// Cada segmento tem sua própria pasta raiz (conta de coordenação diferente). Dentro dela,
// o app cria as pastas sozinho:
//   Turma > Aluno > Atividade > foto.jpg
//   Turma > "Não identificados" > Atividade > foto.jpg   (enquanto pendente)
//   Turma > "Registros do Aluno" > Aluno > Data - Título > arquivo
//
// Modelo "pasta-comum": cada professora recebe permissão só na pasta da(s) turma(s) dela.
// O modelo antigo "drive-compartilhado" (acesso ao Drive inteiro) não é mais usado,
// mas o código continua aceitando, caso algum segmento novo precise.

import { segmentoDaTurma } from "./turmas";

export type ModeloDrive = "pasta-comum" | "drive-compartilhado";

export const DRIVE_CONFIG = {
  // ID do cliente OAuth (console.cloud.google.com > Google Auth Platform > Clientes).
  // Ao publicar num endereço novo (Vercel), cadastre esse endereço em
  // "Origens JavaScript autorizadas" desse cliente, senão o login do Google falha.
  oauthClientId: "682723749105-sgprktaoi62apl8bo7r114a3u7q7ae4a.apps.googleusercontent.com",

  // Acesso completo ao Drive: as pastas raiz já existiam antes do app (com o escopo
  // restrito "drive.file" o app não as enxergaria). A tela de consentimento OAuth é
  // "Interno" (só contas @colegioarena.com.br), então não precisa de verificação do Google.
  scope: "https://www.googleapis.com/auth/drive",

  segmentos: {
    anosIniciais: {
      raizId: "13VZ3o5_3F6FYFYhb-x9ikJ9JeKm4xpJ7", // "Fotos Anos Iniciais 2026"
      modelo: "pasta-comum" as ModeloDrive,
    },
    fundamental1: {
      raizId: "1MEHLJuStCYyH5yjqxhg-JCa4Ha80DJjy", // "Fotos Fund.1 2026"
      modelo: "pasta-comum" as ModeloDrive,
    },
  },

  // Usado só se uma turma não tiver segmento reconhecido (não deve acontecer).
  pastaRaizId: "13VZ3o5_3F6FYFYhb-x9ikJ9JeKm4xpJ7",
};

export function pastaRaizDaTurma(turma: string): string {
  const segmento = segmentoDaTurma(turma);
  return (segmento && DRIVE_CONFIG.segmentos[segmento]?.raizId) || DRIVE_CONFIG.pastaRaizId;
}

export function modeloDaTurma(turma: string): ModeloDrive {
  const segmento = segmentoDaTurma(turma);
  return (segmento && DRIVE_CONFIG.segmentos[segmento]?.modelo) || "drive-compartilhado";
}

"use client";

// Integração com o Google Drive (roda no navegador da professora).
// Cria a estrutura de pastas e envia/move/copia/exclui arquivos usando a autorização
// OAuth dela (Google Identity Services). A janela do Google aparece só na primeira vez
// (ou quando o token expira, ~1h).

import { DRIVE_CONFIG, pastaRaizDaTurma } from "@/lib/drive-config";
import { api } from "./api";

const PASTA_MIME = "application/vnd.google-apps.folder";
export const NOME_PASTA_PENDENTES = "Não identificados";
export const NOME_PASTA_REGISTROS = "Registros do Aluno";

type RespostaToken = { access_token?: string; expires_in?: number | string; error?: string };
type ClienteToken = { requestAccessToken: (opcoes: { prompt: string }) => void };
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (resposta: RespostaToken) => void;
          }) => ClienteToken;
        };
      };
    };
  }
}

let clienteToken: ClienteToken | null = null;
let tokenAtual: { accessToken: string; expiraEm: number } | null = null;
let pendente: { resolve: (t: string) => void; reject: (e: unknown) => void } | null = null;
let emailUsuario: string | null = null;

// Cache em memória das pastas já achadas/criadas nesta sessão.
const cachePastas = new Map<string, string>(); // "paiId::nome" -> pastaId
const cachePastaTurma = new Map<string, string | null>(); // turma -> pastaId

/** E-mail já logado no PhotoClass: evita o Google perguntar "qual conta usar?". */
export function definirEmailUsuario(email: string) {
  emailUsuario = email;
}

async function mensagemDeErroGoogle(resposta: Response) {
  try {
    const dados = await resposta.json();
    return dados?.error?.message || `Erro ${resposta.status}`;
  } catch {
    return `Erro ${resposta.status}`;
  }
}

// ---------- Autorização (OAuth) ----------

function garantirClienteToken(): ClienteToken {
  if (clienteToken) return clienteToken;
  if (!window.google?.accounts) {
    throw new Error("O login do Google ainda não carregou. Recarregue a página.");
  }
  clienteToken = window.google.accounts.oauth2.initTokenClient({
    client_id: DRIVE_CONFIG.oauthClientId,
    scope: DRIVE_CONFIG.scope,
    hint: emailUsuario || undefined,
    callback: (resposta) => {
      if (resposta.error || !resposta.access_token) {
        pendente?.reject(resposta);
        pendente = null;
        return;
      }
      tokenAtual = {
        accessToken: resposta.access_token,
        // margem de 1 minuto antes do vencimento real
        expiraEm: Date.now() + (Number(resposta.expires_in) - 60) * 1000,
      };
      pendente?.resolve(tokenAtual.accessToken);
      pendente = null;
    },
  });
  return clienteToken;
}

function solicitarToken(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    pendente = { resolve, reject };
    garantirClienteToken().requestAccessToken({ prompt });
  });
}

/** Token válido do Drive. Renova em silêncio quando dá; pede consentimento só se precisar. */
export async function garantirTokenAcesso(): Promise<string> {
  if (tokenAtual && Date.now() < tokenAtual.expiraEm) return tokenAtual.accessToken;
  try {
    return await solicitarToken("");
  } catch {
    return await solicitarToken("consent");
  }
}

/**
 * Sempre mostra a tela de escolher conta do Google. Usado nas ações de admin, para ter
 * certeza de qual conta está autorizando (evita usar sem querer uma conta sem acesso às raízes).
 */
export async function garantirTokenAcessoComEscolhaDeConta(): Promise<string> {
  tokenAtual = null;
  return solicitarToken("consent");
}

/** Qual conta está por trás de um token (o "hint" só sugere a conta, não garante). */
export async function obterEmailAutorizado(accessToken: string): Promise<string | null> {
  const resposta = await fetch("https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resposta.ok) return null;
  const dados = await resposta.json();
  return dados?.user?.emailAddress || null;
}

// ---------- Pastas ----------

async function buscarPasta(nome: string, paiId: string, accessToken: string): Promise<string | null> {
  const nomeEscapado = nome.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const q = `name='${nomeEscapado}' and '${paiId}' in parents and mimeType='${PASTA_MIME}' and trashed=false`;
  const url =
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
    `&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives&fields=files(id,name)`;
  const resposta = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!resposta.ok) throw new Error(`Erro ao buscar a pasta "${nome}" no Drive: ${await mensagemDeErroGoogle(resposta)}`);
  const dados = await resposta.json();
  return dados.files?.length ? dados.files[0].id : null;
}

async function criarPasta(nome: string, paiId: string, accessToken: string): Promise<string> {
  const resposta = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: nome, mimeType: PASTA_MIME, parents: [paiId] }),
  });
  if (!resposta.ok) throw new Error(`Erro ao criar a pasta "${nome}" no Drive: ${await mensagemDeErroGoogle(resposta)}`);
  return (await resposta.json()).id;
}

/** Busca a pasta "nome" dentro de "paiId"; cria se ainda não existir. */
export async function obterOuCriarPasta(nome: string, paiId: string, accessToken: string): Promise<string> {
  const chave = `${paiId}::${nome}`;
  const emCache = cachePastas.get(chave);
  if (emCache) return emCache;
  const pastaId = (await buscarPasta(nome, paiId, accessToken)) ?? (await criarPasta(nome, paiId, accessToken));
  cachePastas.set(chave, pastaId);
  return pastaId;
}

// ---------- ID da pasta de cada turma (guardado no banco) ----------
// A professora só tem acesso à pasta da turma dela, não à raiz do segmento; então ela não
// consegue "achar" a própria pasta pela busca. O admin guarda o ID ao liberar a turma.

export async function obterPastaTurmaConhecida(turma: string): Promise<string | null> {
  if (cachePastaTurma.has(turma)) return cachePastaTurma.get(turma) ?? null;
  try {
    const { pastaId } = await api<{ pastaId: string | null }>(`/api/pastas-turma?turma=${encodeURIComponent(turma)}`);
    cachePastaTurma.set(turma, pastaId);
    return pastaId;
  } catch (erro) {
    console.warn(`Não consegui ler a pasta conhecida da turma "${turma}":`, erro);
    return null; // não guarda erro no cache: tenta de novo na próxima
  }
}

export async function registrarPastaTurma(turma: string, pastaId: string) {
  cachePastaTurma.set(turma, pastaId);
  try {
    await api("/api/pastas-turma", { method: "PUT", body: { turma, pastaId } });
  } catch (erro) {
    console.warn(`Não consegui salvar a pasta conhecida da turma "${turma}":`, erro);
  }
}

/** Pasta da turma: o ID guardado no banco ou, se ainda não houver, busca pela raiz (e guarda). */
export async function obterPastaDaTurma(turma: string, accessToken: string): Promise<string> {
  let pastaTurma = await obterPastaTurmaConhecida(turma);
  if (!pastaTurma) {
    pastaTurma = await obterOuCriarPasta(turma, pastaRaizDaTurma(turma), accessToken);
    void registrarPastaTurma(turma, pastaTurma);
  }
  return pastaTurma;
}

/** Destino de uma foto: Turma > Aluno > Atividade, ou Turma > "Não identificados" > Atividade. */
export async function obterPastaDestino(
  dados: { turma: string; alunoNome: string | null; pendente: boolean; atividade: string | null },
  accessToken: string,
): Promise<string> {
  const pastaTurma = await obterPastaDaTurma(dados.turma, accessToken);
  const pastaAlunoOuPendentes = await obterOuCriarPasta(
    dados.pendente || !dados.alunoNome ? NOME_PASTA_PENDENTES : dados.alunoNome,
    pastaTurma,
    accessToken,
  );
  if (!dados.atividade) return pastaAlunoOuPendentes;
  return obterOuCriarPasta(dados.atividade, pastaAlunoOuPendentes, accessToken);
}

/** Esquece o cache (depois de apagar a pasta de uma turma). */
export function esquecerPastasEmCache() {
  cachePastas.clear();
  cachePastaTurma.clear();
}

// ---------- Arquivos ----------

export type ArquivoDrive = { id: string; webViewLink?: string };

export async function enviarArquivo(blob: Blob, nomeArquivo: string, pastaId: string, accessToken: string): Promise<ArquivoDrive> {
  const metadados = { name: nomeArquivo, parents: [pastaId] };
  const boundary = "photoclass-" + Math.random().toString(36).slice(2);
  const corpo = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadados)}\r\n`,
    `--${boundary}\r\nContent-Type: ${blob.type || "application/octet-stream"}\r\n\r\n`,
    blob,
    `\r\n--${boundary}--`,
  ]);
  const resposta = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${boundary}` },
      body: corpo,
    },
  );
  if (!resposta.ok) throw new Error(`Erro ao enviar "${nomeArquivo}" pro Drive: ${await mensagemDeErroGoogle(resposta)}`);
  return resposta.json();
}

/** Cópia de um arquivo em outra pasta (uma foto com mais de um aluno aparece na pasta de cada um). */
export async function copiarArquivo(fileId: string, novaPastaId: string, novoNome: string, accessToken: string): Promise<ArquivoDrive> {
  const resposta = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}/copy?supportsAllDrives=true&fields=id,webViewLink`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: novoNome, parents: [novaPastaId] }),
    },
  );
  if (!resposta.ok) throw new Error(`Erro ao copiar o arquivo no Drive: ${await mensagemDeErroGoogle(resposta)}`);
  return resposta.json();
}

export async function moverArquivo(fileId: string, pastaOrigemId: string, pastaDestinoId: string, accessToken: string) {
  const url =
    `https://www.googleapis.com/drive/v3/files/${fileId}` +
    `?addParents=${pastaDestinoId}&removeParents=${pastaOrigemId}&supportsAllDrives=true&fields=id,parents`;
  const resposta = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${accessToken}` } });
  if (!resposta.ok) throw new Error(`Erro ao mover o arquivo no Drive: ${await mensagemDeErroGoogle(resposta)}`);
  return resposta.json();
}

/** Exclui um arquivo ou uma pasta inteira (404 = já não existe, ignora). */
export async function excluirArquivo(fileId: string, accessToken: string) {
  const resposta = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resposta.ok && resposta.status !== 404) {
    throw new Error(`Erro ao excluir no Drive: ${await mensagemDeErroGoogle(resposta)}`);
  }
}

// ---------- Permissões ----------

/** Editor só numa pasta (modelo "pasta-comum"): a professora vê só a(s) turma(s) dela. */
export async function concederAcessoEditorPasta(pastaId: string, email: string, accessToken: string) {
  const resposta = await fetch(
    `https://www.googleapis.com/drive/v3/files/${pastaId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "writer", type: "user", emailAddress: email }),
    },
  );
  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => null);
    if (dados?.error?.message?.toLowerCase().includes("already")) return;
    throw new Error(`Erro ao dar acesso à pasta: ${dados?.error?.message || resposta.status}`);
  }
}

/** Modelo antigo (Drive Compartilhado): acesso ao Drive inteiro. Mantido só por compatibilidade. */
export async function adicionarMembroDriveCompartilhado(driveId: string, email: string, accessToken: string) {
  const resposta = await fetch(
    `https://www.googleapis.com/drive/v3/files/${driveId}/permissions?supportsAllDrives=true&sendNotificationEmail=false`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: "fileOrganizer", type: "user", emailAddress: email }),
    },
  );
  if (!resposta.ok) {
    const dados = await resposta.json().catch(() => null);
    if (dados?.error?.message?.toLowerCase().includes("already")) return;
    throw new Error(`Erro ao dar acesso ao Drive Compartilhado: ${dados?.error?.message || resposta.status}`);
  }
}

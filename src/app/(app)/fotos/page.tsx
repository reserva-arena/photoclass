"use client";

// Envio de fotos + reconhecimento facial. Usa face-api.js (TensorFlow.js) no navegador da
// professora: nenhuma foto sai do aparelho até o momento de salvar.

import Script from "next/script";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import {
  arquivoParaDataUrl, carregarImagem, comprimirParaEnvio, redimensionar, removerDuplicatas,
} from "@/lib/cliente/imagens";
import {
  definirEmailUsuario, enviarArquivo, garantirTokenAcesso, garantirTokenAcessoComEscolhaDeConta,
  obterEmailAutorizado, obterPastaDestino,
} from "@/lib/cliente/drive";
import { abrirCapturaCamera } from "@/lib/cliente/camera";
import { abrirLightbox, hojeIso, separarDataEAtividade } from "@/lib/cliente/util";
import { avisarPendentesMudaram, useUsuario } from "@/componentes/UsuarioContexto";
import BarraProgresso, { type Progresso } from "@/componentes/BarraProgresso";
import { TURMAS } from "@/lib/turmas";

const MODEL_URL = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights";
const LIMIAR_RECONHECIMENTO = 0.6; // menor = mais rígido (acima disso = "não reconhecido")
const LIMIAR_ALTA_CONFIANCA = 0.55; // aceita automático quando a distância fica abaixo disso
const RESOLUCAO_DETECCAO = 608; // maior = acha rostos menores (fotos de grupo), mas é mais lento
const LIMITE_FOTOS_POR_ENVIO = 50; // no celular, evita travar o navegador
const IGNORAR = "__ignorar__";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const faceapi: any;

type AlunoRef = { id: string; nome: string; fotos: string[] };
type Face = { alunoId: string | null; alunoNome: string | null; distancia: number; duplicadoNaFoto?: boolean; semDeteccao?: boolean };
type Resultado = {
  arquivo: File;
  miniatura: string;
  faces: Face[];
  // Escolhas da professora:
  ignorada: boolean;
  /** Rostos automáticos: índice do rosto -> alunoId, "" (pendente) ou IGNORAR. */
  correcoes: Record<number, string>;
  corrigindo: Record<number, boolean>;
  /** Alunos marcados na checklist dos rostos a conferir. */
  marcados: string[];
  detalhesAbertos: boolean;
};

function ehAltaConfianca(face: Face) {
  return Boolean(face.alunoId) && face.distancia < LIMIAR_ALTA_CONFIANCA && !face.duplicadoNaFoto;
}

let modelosCarregados = false;
async function carregarModelos() {
  if (modelosCarregados) return;
  if (typeof faceapi === "undefined") throw new Error("O reconhecimento facial ainda não carregou. Aguarde alguns segundos e tente de novo.");
  await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
  await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
  await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
  modelosCarregados = true;
}

export default function Fotos() {
  const usuario = useUsuario();
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;

  const [turmasComAluno, setTurmasComAluno] = useState<string[] | null>(null);
  const [turma, setTurma] = useState("");
  const [alunosDaTurma, setAlunosDaTurma] = useState<AlunoRef[]>([]);
  const [modoAtividade, setModoAtividade] = useState<"nova" | "existente">("nova");
  const [atividadeNova, setAtividadeNova] = useState("");
  const [atividadeExistente, setAtividadeExistente] = useState("");
  const [atividadesRecentes, setAtividadesRecentes] = useState<string[] | null>(null);
  const [erroAtividades, setErroAtividades] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState("");
  const [textoProcessar, setTextoProcessar] = useState("");
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [progresso, setProgresso] = useState<Progresso>(null);
  const [salvando, setSalvando] = useState("");
  const [sucesso, setSucesso] = useState<{ texto: string; pendentes: number } | null>(null);
  const inputArquivos = useRef<HTMLInputElement>(null);

  useEffect(() => definirEmailUsuario(usuario.email), [usuario.email]);

  // Turmas: professora vê as liberadas; admin vê as que já têm aluno cadastrado.
  useEffect(() => {
    if (usuario.turmas !== null) {
      setTurmasComAluno([...usuario.turmas].sort());
      return;
    }
    api<{ alunos: { turma: string }[] }>("/api/alunos")
      .then((r) => setTurmasComAluno([...new Set(r.alunos.map((a) => a.turma))].sort()))
      .catch(() => setTurmasComAluno(TURMAS.map((t) => t.nome)));
  }, [usuario.turmas]);

  async function carregarAtividades(t: string) {
    setAtividadesRecentes(null);
    setErroAtividades(false);
    try {
      const r = await api<{ atividades: string[] }>(`/api/fotos/atividades?turma=${encodeURIComponent(t)}`);
      setAtividadesRecentes(r.atividades);
    } catch {
      setErroAtividades(true);
    }
  }

  async function escolherTurma(t: string) {
    setTurma(t);
    setResultados(null);
    setSucesso(null);
    setAlunosDaTurma([]);
    if (!t) return;
    try {
      const r = await api<{ alunos: AlunoRef[] }>(`/api/reconhecimento?turma=${encodeURIComponent(t)}`);
      setAlunosDaTurma(r.alunos);
    } catch (e) {
      setErro(mensagemDe(e));
    }
    void carregarAtividades(t);
  }

  function definirArquivos(lista: File[]) {
    if (lista.length > LIMITE_FOTOS_POR_ENVIO) {
      setErro(
        `Selecione no máximo ${LIMITE_FOTOS_POR_ENVIO} fotos por vez (você selecionou ${lista.length}). Envie em grupos menores - use "Continuar uma atividade" pra juntar tudo na mesma pasta depois.`,
      );
      setArquivos([]);
      if (inputArquivos.current) inputArquivos.current.value = "";
      return;
    }
    setErro("");
    setInfo("");
    setArquivos(lista);
  }

  async function tirarFotos() {
    const capturadas = await abrirCapturaCamera();
    if (capturadas.length) definirArquivos([...arquivos, ...capturadas]);
  }

  // ---------- Reconhecer rostos ----------
  async function processar() {
    setErro("");
    setInfo("");
    setSucesso(null);
    if (modoAtividade === "nova" && !atividadeNova.trim()) {
      setErro("Preencha o nome da atividade antes de continuar.");
      return;
    }
    if (modoAtividade === "existente" && !atividadeExistente) {
      setErro("Selecione a atividade que você quer continuar.");
      return;
    }

    setTextoProcessar("Carregando reconhecimento facial...");
    setProgresso({ percentual: 2, mensagem: "Carregando modelo de reconhecimento facial..." });
    const avisos: string[] = [];

    try {
      await carregarModelos();

      // Descritores de cada aluno, usando TODAS as fotos de referência (melhora ângulos/expressões).
      setTextoProcessar("Analisando alunos da turma...");
      setProgresso({ percentual: 10, mensagem: "Analisando fotos de referência da turma..." });
      const conhecidos = [];
      const semRosto: string[] = [];
      for (const aluno of alunosDaTurma) {
        const descritores = [];
        for (const foto of aluno.fotos) {
          try {
            const img = await carregarImagem(foto);
            const det = await faceapi
              .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: RESOLUCAO_DETECCAO }))
              .withFaceLandmarks()
              .withFaceDescriptor();
            if (det) descritores.push(det.descriptor);
          } catch {
            /* essa foto falhou; tenta as outras */
          }
        }
        if (descritores.length) conhecidos.push(new faceapi.LabeledFaceDescriptors(aluno.id, descritores));
        else semRosto.push(aluno.nome);
      }

      if (semRosto.length) {
        avisos.push(
          `Atenção: não foi possível detectar rosto na foto de referência de: ${semRosto.join(", ")}. Esses alunos NUNCA serão reconhecidos até a foto de referência ser trocada por uma mais nítida/de frente.`,
        );
      }
      if (conhecidos.length === 0) {
        setErro("Não foi possível reconhecer nenhum rosto nas fotos de referência dessa turma.");
        return;
      }
      const comparador = new faceapi.FaceMatcher(conhecidos, LIMIAR_RECONHECIMENTO);

      setTextoProcessar("Verificando fotos repetidas...");
      const { unicos, duplicadas } = await removerDuplicatas(arquivos);
      if (duplicadas > 0) {
        setInfo(`${duplicadas} foto(s) repetida(s) encontrada(s) e ignorada(s). Processando ${unicos.length} foto(s) única(s).`);
      }

      setTextoProcessar("Reconhecendo rostos nas fotos...");
      setProgresso({ percentual: 25, mensagem: `Reconhecendo rostos... (0/${unicos.length})` });
      const novos: Resultado[] = [];
      const comErro: string[] = [];

      for (let i = 0; i < unicos.length; i++) {
        const arquivo = unicos[i];
        // Cada foto isolada: se UMA tiver problema, pula só ela.
        try {
          const img = await carregarImagem(await arquivoParaDataUrl(arquivo));
          const deteccoes = await faceapi
            .detectAllFaces(img, new faceapi.TinyFaceDetectorOptions({ inputSize: RESOLUCAO_DETECCAO }))
            .withFaceLandmarks()
            .withFaceDescriptors();

          const faces: Face[] = deteccoes.map((d: { descriptor: Float32Array }) => {
            const melhor = comparador.findBestMatch(d.descriptor);
            const aluno = melhor.label === "unknown" ? undefined : alunosDaTurma.find((a) => a.id === melhor.label);
            return { alunoId: aluno?.id ?? null, alunoNome: aluno?.nome ?? null, distancia: melhor.distance };
          });

          // O mesmo aluno em dois rostos da MESMA foto é erro: força revisão manual.
          const contagem: Record<string, number> = {};
          faces.forEach((f) => f.alunoId && (contagem[f.alunoId] = (contagem[f.alunoId] || 0) + 1));
          faces.forEach((f) => f.alunoId && contagem[f.alunoId] > 1 && (f.duplicadoNaFoto = true));

          // Nenhum rosto detectado (óculos, ângulo, contraluz): fica pendente, não some.
          if (faces.length === 0) faces.push({ alunoId: null, alunoNome: null, distancia: 1, semDeteccao: true });

          const correcoes: Record<number, string> = {};
          faces.forEach((f, idx) => ehAltaConfianca(f) && (correcoes[idx] = f.alunoId!));
          novos.push({
            arquivo, miniatura: redimensionar(img), faces,
            ignorada: false, correcoes, corrigindo: {}, marcados: [], detalhesAbertos: false,
          });
        } catch (erroFoto) {
          console.error(`Erro ao processar a foto "${arquivo.name}":`, erroFoto);
          comErro.push(arquivo.name);
        }
        setProgresso({
          percentual: 25 + Math.round(((i + 1) / unicos.length) * 70),
          mensagem: `Reconhecendo rostos... (${i + 1}/${unicos.length})`,
        });
      }

      if (comErro.length) {
        avisos.push(`${comErro.length} foto(s) não puderam ser processadas e foram ignoradas: ${comErro.join(", ")}. As demais foram processadas normalmente.`);
      }
      setResultados(novos);
    } catch (e) {
      console.error(e);
      avisos.push(
        `Ocorreu um erro ao processar as fotos: ${mensagemDe(e)}. Tente novamente com menos fotos por vez (ex: 5) pra ver se o problema é uma foto específica.`,
      );
    } finally {
      if (avisos.length) setErro(avisos.join(" "));
      setTextoProcessar("");
      setProgresso(null);
    }
  }

  function atualizar(indice: number, mudanca: (r: Resultado) => Partial<Resultado>) {
    setResultados((lista) => lista && lista.map((r, i) => (i === indice ? { ...r, ...mudanca(r) } : r)));
  }

  // ---------- Salvar no Drive ----------
  async function salvar() {
    if (!resultados) return;
    setSalvando("Conectando ao Drive...");
    setSucesso(null);
    setProgresso({ percentual: 3, mensagem: "Conectando ao Google Drive..." });
    let tokenDiagnostico: string | null = null;

    try {
      const accessToken = await garantirTokenAcesso();
      tokenDiagnostico = accessToken;
      const nomeAtividade = modoAtividade === "existente" ? atividadeExistente : `${hojeIso()} - ${atividadeNova.trim()}`;

      type Item = { indiceFoto: number; aluno: { id: string; nome: string } | null; aprender: boolean };
      const itens: Item[] = [];
      let descartadosAutomatico = 0;

      resultados.forEach((r, indiceFoto) => {
        if (r.ignorada) return;

        // Rostos reconhecidos automaticamente (ou corrigidos pela professora).
        r.faces.forEach((face, idx) => {
          if (!ehAltaConfianca(face)) return;
          const escolha = r.correcoes[idx] ?? face.alunoId!;
          if (escolha === IGNORAR) return;
          const aluno = escolha ? alunosDaTurma.find((a) => a.id === escolha) ?? null : null;
          // Só "aprende" quando foi uma CORREÇÃO manual (trocou o palpite automático).
          itens.push({ indiceFoto, aluno, aprender: Boolean(aluno) && face.alunoId !== aluno!.id });
        });

        // Rostos a conferir: casa cada rosto com um aluno marcado na checklist.
        const aConferir = r.faces.filter((f) => !ehAltaConfianca(f));
        if (aConferir.length === 0) return;
        const marcados = r.marcados
          .map((id) => alunosDaTurma.find((a) => a.id === id))
          .filter((a): a is AlunoRef => Boolean(a));
        // Sem ambiguidade só quando é 1 rosto pra 1 aluno marcado.
        const semAmbiguidade = aConferir.length === 1 && marcados.length === 1;
        // Se a turma inteira já está identificada nessa foto, rosto que sobrar não é de aluno.
        const idsAuto = r.faces.filter(ehAltaConfianca).map((f) => f.alunoId);
        const turmaEsgotada = new Set([...idsAuto, ...marcados.map((m) => m.id)]).size >= alunosDaTurma.length;

        const total = Math.max(aConferir.length, marcados.length);
        for (let i = 0; i < total; i++) {
          const aluno = marcados[i] ?? null;
          if (!aluno && turmaEsgotada) {
            descartadosAutomatico++;
            continue;
          }
          itens.push({ indiceFoto, aluno, aprender: semAmbiguidade && Boolean(aluno) });
        }
      });

      let salvos = 0;
      let pendentes = 0;
      const grupos = new Map<number, string>(); // um id por imagem, compartilhado por todos os rostos dela

      for (let i = 0; i < itens.length; i++) {
        const { indiceFoto, aluno, aprender } = itens[i];
        setSalvando(`Enviando ${i + 1}/${itens.length}...`);
        setProgresso({
          percentual: Math.round(((i + 0.5) / itens.length) * 100),
          mensagem: `Enviando foto ${i + 1} de ${itens.length} pro Drive...`,
        });
        const r = resultados[indiceFoto];
        if (!grupos.has(indiceFoto)) grupos.set(indiceFoto, crypto.randomUUID());

        // Versão boa (não a miniatura) a partir do arquivo original.
        const blob = await comprimirParaEnvio(await carregarImagem(await arquivoParaDataUrl(r.arquivo)));
        const pastaDestino = await obterPastaDestino(
          { turma, alunoNome: aluno?.nome ?? null, pendente: !aluno, atividade: nomeAtividade },
          accessToken,
        );
        const nomeBase = (aluno ? aluno.nome : "nao-identificado").replace(/[\\/:*?"<>|]/g, "_");
        const arquivoDrive = await enviarArquivo(blob, `${nomeBase}_${Date.now()}_${i}.jpg`, pastaDestino, accessToken);

        await api("/api/fotos", {
          body: {
            turma,
            atividade: nomeAtividade,
            alunoId: aluno?.id ?? null,
            miniatura: r.miniatura,
            driveFileId: arquivoDrive.id,
            driveViewLink: arquivoDrive.webViewLink,
            drivePastaId: pastaDestino,
            grupoFotoId: grupos.get(indiceFoto),
            aprender,
          },
        });
        salvos++;
        if (!aluno) pendentes++;
      }

      setProgresso({ percentual: 100, mensagem: "Concluído!" });
      setSucesso({
        texto:
          `✅ ${salvos} foto(s) salva(s) com sucesso no Google Drive! Já pode apagar essas fotos do celular, se quiser liberar espaço.` +
          (descartadosAutomatico > 0
            ? ` (${descartadosAutomatico} rosto(s) extra(s) ignorado(s) automaticamente - a turma toda já tinha sido identificada nessa(s) foto(s))`
            : ""),
        pendentes,
      });
      avisarPendentesMudaram();
      setResultados(null);
      setArquivos([]);
      setAtividadeNova("");
      if (inputArquivos.current) inputArquivos.current.value = "";
      void carregarAtividades(turma);
    } catch (e) {
      console.error(e);
      // Mostra qual conta Google autorizou: a causa mais comum de "File not found".
      const contaAutorizada = tokenDiagnostico ? await obterEmailAutorizado(tokenDiagnostico) : null;
      const linhaConta = contaAutorizada
        ? `\n\nConta do Google autorizada no momento: ${contaAutorizada}\n(se esse não for o e-mail da escola, é isso - toque em OK e troque de conta a seguir)`
        : "";
      if (confirm(`Erro ao salvar as fotos no Drive:\n\n${mensagemDe(e)}${linhaConta}\n\nDeseja trocar de conta agora e tentar de novo?`)) {
        try {
          await garantirTokenAcessoComEscolhaDeConta();
          alert('Conta atualizada. Toque em "Salvar fotos confirmadas" de novo pra tentar salvar as fotos.');
        } catch {
          alert("Não foi possível trocar de conta. Tente sair e entrar de novo no PhotoClass.");
        }
      }
    } finally {
      setSalvando("");
      setProgresso(null);
    }
  }

  // ---------- Resumo dos resultados ----------
  const resumo = useMemo(() => {
    if (!resultados) return "";
    const totalRostos = resultados.reduce((s, r) => s + r.faces.length, 0);
    const auto = resultados.reduce((s, r) => s + r.faces.filter(ehAltaConfianca).length, 0);
    return auto > 0
      ? `${resultados.length} foto(s) processada(s), ${totalRostos} rosto(s) — ${auto} reconhecido(s) automaticamente, ${totalRostos - auto} para conferir`
      : `${resultados.length} foto(s) processada(s), ${totalRostos} rosto(s) encontrado(s)`;
  }, [resultados]);

  const processando = Boolean(textoProcessar);
  const ocupado = processando || Boolean(salvando);

  function opcaoIgnorar(r: Resultado, i: number) {
    return (
      <label className="foto-ignorar-opcao">
        <input type="checkbox" checked={r.ignorada} onChange={(e) => atualizar(i, () => ({ ignorada: e.target.checked }))} />{" "}
        ⚠️ Está errado? Desconsidere esta foto (não é da turma / não interessa)
      </label>
    );
  }

  function facesAuto(r: Resultado, i: number) {
    return (
      <>
        {r.faces.map((face, idx) =>
          !ehAltaConfianca(face) ? null : (
            <div className="result-face face-auto" key={idx}>
              {!r.corrigindo[idx] ? (
                <div className="face-auto-badge">
                  <span className="face-auto-check">✓</span>
                  <span>{face.alunoNome}</span>
                  <button
                    type="button" className="face-auto-corrigir" disabled={r.ignorada}
                    onClick={() => atualizar(i, (x) => ({ corrigindo: { ...x.corrigindo, [idx]: true } }))}
                  >
                    Não é esse aluno? Corrigir
                  </button>
                </div>
              ) : (
                <select
                  className="face-select" disabled={r.ignorada}
                  value={r.correcoes[idx] ?? ""}
                  onChange={(e) => atualizar(i, (x) => ({ correcoes: { ...x.correcoes, [idx]: e.target.value } }))}
                >
                  <option value="">Aguardando identificação</option>
                  {alunosDaTurma.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  <option value={IGNORAR}>Ignorar (não é aluno)</option>
                </select>
              )}
            </div>
          ),
        )}
      </>
    );
  }

  const naoResolvidas = resultados?.map((r, i) => ({ r, i })).filter(({ r }) => !(r.faces.every(ehAltaConfianca) && r.faces.length > 0)) ?? [];
  const resolvidas = resultados?.map((r, i) => ({ r, i })).filter(({ r }) => r.faces.every(ehAltaConfianca) && r.faces.length > 0) ?? [];
  const totalRostos = resultados?.reduce((s, r) => s + r.faces.length, 0) ?? 0;

  return (
    <main className="app-main">
      <Script src="https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js" strategy="afterInteractive" />
      <BarraProgresso progresso={progresso} />

      <section className="card">
        <h2>1. Selecionar turma</h2>
        <p className="card-subtitle">O reconhecimento compara só com os alunos dessa turma</p>
        <div className="field">
          <label htmlFor="turma-select">Turma</label>
          <select id="turma-select" value={turma} onChange={(e) => escolherTurma(e.target.value)} disabled={ocupado}>
            {semTurma ? (
              <option value="">Nenhuma turma liberada pra você</option>
            ) : turmasComAluno === null ? (
              <option value="">Carregando turmas...</option>
            ) : turmasComAluno.length === 0 ? (
              <option value="">Nenhum aluno cadastrado ainda</option>
            ) : (
              <>
                <option value="">Selecione uma turma</option>
                {turmasComAluno.map((t) => <option key={t} value={t}>{t}</option>)}
              </>
            )}
          </select>
        </div>
      </section>

      {turma && (
        <section className="card">
          <h2>2. Enviar fotos</h2>
          <p className="card-subtitle">{alunosDaTurma.length} aluno(s) nessa turma</p>
          <p className="card-subtitle">
            📸 Só fotos aqui (é onde o reconhecimento automático de rosto acontece). Vídeos, documentos ou tarefas de um
            aluno específico vão no <Link href="/registros">Registros do Aluno</Link>.
          </p>

          <div className="field">
            <label>Atividade</label>
            <div className="galeria-modo-toggle">
              <button
                type="button" className={`galeria-modo-btn${modoAtividade === "nova" ? " galeria-modo-btn--ativo" : ""}`}
                onClick={() => setModoAtividade("nova")}
              >
                + Nova atividade
              </button>
              <button
                type="button" className={`galeria-modo-btn${modoAtividade === "existente" ? " galeria-modo-btn--ativo" : ""}`}
                onClick={() => setModoAtividade("existente")}
              >
                Continuar uma atividade
              </button>
            </div>
          </div>

          {modoAtividade === "nova" ? (
            <div className="field">
              <input
                type="text" placeholder="Ex: Passeio ao Zoológico, Dia do Folclore..."
                value={atividadeNova} onChange={(e) => setAtividadeNova(e.target.value)}
              />
            </div>
          ) : (
            <div className="field">
              <select value={atividadeExistente} onChange={(e) => setAtividadeExistente(e.target.value)}>
                {erroAtividades ? (
                  <option value="">Não foi possível carregar - use &quot;Nova atividade&quot;</option>
                ) : atividadesRecentes === null ? (
                  <option value="">Carregando atividades recentes...</option>
                ) : atividadesRecentes.length === 0 ? (
                  <option value="">Nenhuma atividade recente nessa turma ainda</option>
                ) : (
                  <>
                    <option value="">Selecione a atividade</option>
                    {atividadesRecentes.map((a) => {
                      const { dataFormatada, nome } = separarDataEAtividade(a);
                      return <option key={a} value={a}>{dataFormatada ? `${dataFormatada} - ` : ""}{nome}</option>;
                    })}
                  </>
                )}
              </select>
              <p className="card-subtitle" style={{ marginTop: 4 }}>
                Use pra continuar enviando fotos da mesma atividade (ex: mais de 50 fotos de um evento), sem criar uma
                pasta duplicada.
              </p>
            </div>
          )}

          <div className="field">
            <label htmlFor="fotos-input">Fotos (máximo 50 por vez){arquivos.length > 0 ? ` · ${arquivos.length} selecionada(s)` : ""}</label>
            <input
              ref={inputArquivos} type="file" id="fotos-input" accept="image/*" multiple
              onChange={(e) => definirArquivos([...(e.target.files ?? [])])}
            />
            <button type="button" className="btn-ghost camera-abrir-btn" onClick={tirarFotos} disabled={ocupado}>
              📷 Ou tirar fotos agora
            </button>
          </div>

          {info && <p className="success-message" role="status">{info}</p>}
          {erro && <p className="error-message" role="alert">{erro}</p>}

          <button className="btn-primary" disabled={arquivos.length === 0 || ocupado} onClick={processar}>
            <span>{textoProcessar || "Reconhecer rostos"}</span>
          </button>
        </section>
      )}

      {(resultados || sucesso) && (
        <section className="card">
          <h2>3. Resultados</h2>
          {resultados && (
            <>
              <p className="card-subtitle">{resumo}</p>
              <div className="results-list">
                {naoResolvidas.map(({ r, i }) => {
                  const idsAuto = new Set(r.faces.filter(ehAltaConfianca).map((f) => f.alunoId));
                  const aConferir = r.faces.filter((f) => !ehAltaConfianca(f));
                  return (
                    <div className={`result-item${r.ignorada ? " result-item--ignorada" : ""}`} key={i}>
                      <img
                        src={r.miniatura} alt={`Foto ${i + 1}`} className="result-photo result-photo--grande js-abrir-foto"
                        onClick={() => abrirLightbox(r.miniatura)}
                      />
                      <div className="result-faces">
                        {facesAuto(r, i)}
                        {aConferir.length > 0 && (
                          <div className="result-face">
                            <p className="card-subtitle" style={{ margin: "0 0 6px" }}>
                              {aConferir.length} rosto(s) pra conferir nessa foto
                              {aConferir.some((f) => f.semDeteccao) ? " (algum não foi detectado automaticamente)" : ""} - marque quem aparece:
                            </p>
                            <div className="revisao-alunos-checklist foto-checklist">
                              {alunosDaTurma.filter((a) => !idsAuto.has(a.id)).map((a) => (
                                <label className="revisao-aluno-opcao" key={a.id}>
                                  <input
                                    type="checkbox" disabled={r.ignorada}
                                    checked={r.marcados.includes(a.id)}
                                    onChange={(e) =>
                                      atualizar(i, (x) => ({
                                        marcados: e.target.checked ? [...x.marcados, a.id] : x.marcados.filter((m) => m !== a.id),
                                      }))
                                    }
                                  />{" "}
                                  {a.nome}
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                        {opcaoIgnorar(r, i)}
                      </div>
                    </div>
                  );
                })}

                {resolvidas.length > 0 && (
                  <>
                    <p className="card-subtitle" style={{ margin: "14px 0 6px" }}>
                      ✅ {resolvidas.length} foto(s) já reconhecida(s) automaticamente (nada a fazer)
                    </p>
                    <div className="fotos-resolvidas-grid">
                      {resolvidas.map(({ r, i }) => (
                        <div className={`foto-resolvida result-item${r.ignorada ? " result-item--ignorada" : ""}`} key={i}>
                          <img
                            src={r.miniatura} alt={`Foto ${i + 1}`} className="foto-resolvida-img js-abrir-foto"
                            onClick={() => abrirLightbox(r.miniatura)}
                          />
                          <div className="foto-resolvida-info">
                            <span className="foto-resolvida-nomes">✓ {r.faces.map((f) => f.alunoNome).join(", ")}</span>
                            <button
                              type="button" className="foto-resolvida-detalhes-btn"
                              onClick={() => atualizar(i, (x) => ({ detalhesAbertos: !x.detalhesAbertos }))}
                            >
                              {r.detalhesAbertos ? "Esconder" : "Detalhes / corrigir"}
                            </button>
                          </div>
                          {r.detalhesAbertos && (
                            <div className="foto-resolvida-detalhes">
                              {facesAuto(r, i)}
                              {opcaoIgnorar(r, i)}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {totalRostos > 0 && (
                <button className="btn-primary" style={{ marginTop: "1rem" }} disabled={ocupado} onClick={salvar}>
                  {salvando || "Salvar fotos confirmadas"}
                </button>
              )}
            </>
          )}

          {sucesso && (
            <>
              <p className="success-message" role="status" style={{ marginTop: "1rem" }}>{sucesso.texto}</p>
              <Link
                href={`/revisao?turma=${encodeURIComponent(turma)}`}
                className={`btn-ghost${sucesso.pendentes === 0 ? " save-review-link--ok" : ""}`}
                style={{ display: "block", textAlign: "center", textDecoration: "none", marginTop: 10 }}
              >
                {sucesso.pendentes > 0
                  ? `👉 Ver ${sucesso.pendentes} foto(s) pendente(s) na Revisão`
                  : "🎉 Nenhuma foto pendente - tudo já identificado!"}
              </Link>
            </>
          )}
        </section>
      )}
    </main>
  );
}

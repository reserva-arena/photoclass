"use client";

// Registros do Aluno: envio manual (sem reconhecimento facial) de fotos, vídeos ou documentos
// de um aluno. Estrutura no Drive: Turma > Registros do Aluno > Aluno > Data - Título > arquivo(s).
// Como fica dentro da pasta da turma, a professora já tem acesso (mesma permissão da turma).

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import {
  NOME_PASTA_REGISTROS, definirEmailUsuario, enviarArquivo, garantirTokenAcesso, obterOuCriarPasta, obterPastaDaTurma,
} from "@/lib/cliente/drive";
import { abrirCapturaCamera } from "@/lib/cliente/camera";
import { hojeIso } from "@/lib/cliente/util";
import { useUsuario } from "@/componentes/UsuarioContexto";
import OpcoesTurmas from "@/componentes/SelectTurmas";
import BarraProgresso, { type Progresso } from "@/componentes/BarraProgresso";

type AlunoSimples = { id: string; nome: string };
type Titulo = { titulo: string; pastaId: string };

export default function Registros() {
  const usuario = useUsuario();
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;

  const [turma, setTurma] = useState("");
  const [alunos, setAlunos] = useState<AlunoSimples[] | null>(null);
  const [erroAlunos, setErroAlunos] = useState(false);
  const [alunoId, setAlunoId] = useState("");
  const [modoTitulo, setModoTitulo] = useState<"novo" | "existente">("novo");
  const [titulo, setTitulo] = useState("");
  const [titulos, setTitulos] = useState<Titulo[] | null>(null);
  const [erroTitulos, setErroTitulos] = useState(false);
  const [pastaExistente, setPastaExistente] = useState("");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [enviando, setEnviando] = useState("");
  const [progresso, setProgresso] = useState<Progresso>(null);
  const inputArquivos = useRef<HTMLInputElement>(null);

  useEffect(() => definirEmailUsuario(usuario.email), [usuario.email]);

  function limparArquivos() {
    setArquivos([]);
    if (inputArquivos.current) inputArquivos.current.value = "";
  }

  async function escolherTurma(t: string) {
    setTurma(t);
    setErro("");
    setSucesso("");
    setAlunoId("");
    setAlunos(null);
    setErroAlunos(false);
    if (!t) return;
    try {
      const r = await api<{ alunos: AlunoSimples[] }>(`/api/alunos?turma=${encodeURIComponent(t)}`);
      setAlunos([...r.alunos].sort((a, b) => a.nome.localeCompare(b.nome)));
    } catch {
      setErroAlunos(true);
    }
  }

  async function escolherAluno(id: string) {
    setAlunoId(id);
    setModoTitulo("novo");
    setTitulo("");
    setPastaExistente("");
    setTitulos(null);
    setErroTitulos(false);
    if (!id) return;
    try {
      const r = await api<{ titulos: Titulo[] }>(
        `/api/registros/titulos?turma=${encodeURIComponent(turma)}&alunoId=${encodeURIComponent(id)}`,
      );
      setTitulos(r.titulos);
    } catch {
      setErroTitulos(true);
    }
  }

  async function tirarFotos() {
    const capturadas = await abrirCapturaCamera();
    if (capturadas.length) setArquivos((a) => [...a, ...capturadas]);
  }

  const aluno = alunos?.find((a) => a.id === alunoId);
  const tituloEscolhido = modoTitulo === "novo" ? titulo.trim() : titulos?.find((t) => t.pastaId === pastaExistente)?.titulo ?? "";
  const podeEnviar = Boolean(aluno && tituloEscolhido && arquivos.length > 0 && !enviando);

  async function enviar() {
    if (!aluno || !tituloEscolhido || arquivos.length === 0) return;
    setErro("");
    setSucesso("");
    setEnviando("Conectando ao Drive...");
    setProgresso({ percentual: 3, mensagem: "Conectando ao Google Drive..." });

    try {
      const accessToken = await garantirTokenAcesso();
      let pastaEnvio: string;
      if (modoTitulo === "existente") {
        pastaEnvio = pastaExistente; // já sabemos o ID: não recria o caminho
      } else {
        const pastaTurma = await obterPastaDaTurma(turma, accessToken);
        const pastaRegistros = await obterOuCriarPasta(NOME_PASTA_REGISTROS, pastaTurma, accessToken);
        const pastaAluno = await obterOuCriarPasta(aluno.nome, pastaRegistros, accessToken);
        pastaEnvio = await obterOuCriarPasta(`${hojeIso()} - ${tituloEscolhido}`, pastaAluno, accessToken);
      }

      for (let i = 0; i < arquivos.length; i++) {
        const arquivo = arquivos[i];
        setProgresso({ percentual: Math.round(((i + 0.5) / arquivos.length) * 100), mensagem: `Enviando arquivo ${i + 1} de ${arquivos.length}...` });
        setEnviando(`Enviando ${i + 1}/${arquivos.length}...`);
        const nomeArquivo = arquivo.name || `arquivo_${Date.now()}_${i}`;
        const doDrive = await enviarArquivo(arquivo, nomeArquivo, pastaEnvio, accessToken);
        await api("/api/registros", {
          body: {
            turma, alunoId: aluno.id, titulo: tituloEscolhido, nomeArquivo, tipo: arquivo.type,
            driveFileId: doDrive.id, driveViewLink: doDrive.webViewLink, drivePastaId: pastaEnvio,
          },
        });
      }

      setSucesso(`✅ ${arquivos.length} arquivo(s) enviado(s) pros registros de ${aluno.nome}!`);
      limparArquivos();
      setAlunoId("");
      setTitulo("");
      setModoTitulo("novo");
    } catch (e) {
      console.error(e);
      setErro(`Erro ao enviar: ${mensagemDe(e)}`);
    } finally {
      setEnviando("");
      setProgresso(null);
    }
  }

  return (
    <main className="app-main">
      <BarraProgresso progresso={progresso} />
      <section className="card">
        <h2>Registros do Aluno</h2>
        <p className="card-subtitle">
          Envie fotos, vídeos ou documentos de tarefas direto pros registros de um aluno específico - fica separado das
          fotos de atividade.
        </p>
        <p className="card-subtitle">
          💡 Fotos de uma atividade da turma inteira (com reconhecimento automático) continuam indo em{" "}
          <Link href="/fotos">Fotos</Link>. Aqui é pra trabalhos/tarefas de 1 aluno por vez - qualquer tipo de arquivo.
        </p>

        <div className="field">
          <label htmlFor="registros-turma">Turma</label>
          <select id="registros-turma" value={turma} onChange={(e) => escolherTurma(e.target.value)} disabled={Boolean(enviando)}>
            {semTurma ? (
              <option value="">Nenhuma turma liberada pra você</option>
            ) : (
              <>
                <option value="">Selecione a turma</option>
                <OpcoesTurmas filtro={usuario.turmas} />
              </>
            )}
          </select>
        </div>

        {turma && (
          <div className="field">
            <label htmlFor="registros-aluno">Aluno</label>
            <select id="registros-aluno" value={alunoId} onChange={(e) => escolherAluno(e.target.value)} disabled={Boolean(enviando)}>
              {erroAlunos ? (
                <option value="">Erro ao carregar alunos</option>
              ) : alunos === null ? (
                <option value="">Carregando alunos...</option>
              ) : alunos.length === 0 ? (
                <option value="">Nenhum aluno cadastrado nessa turma ainda</option>
              ) : (
                <>
                  <option value="">Selecione o aluno</option>
                  {alunos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </>
              )}
            </select>
          </div>
        )}

        {aluno && (
          <>
            <div className="field">
              <label>Título</label>
              <div className="galeria-modo-toggle">
                <button type="button" className={`galeria-modo-btn${modoTitulo === "novo" ? " galeria-modo-btn--ativo" : ""}`} onClick={() => setModoTitulo("novo")}>
                  + Novo título
                </button>
                <button type="button" className={`galeria-modo-btn${modoTitulo === "existente" ? " galeria-modo-btn--ativo" : ""}`} onClick={() => setModoTitulo("existente")}>
                  Continuar um já existente
                </button>
              </div>
            </div>

            {modoTitulo === "novo" ? (
              <div className="field">
                <input
                  type="text" placeholder="Ex: Atividade de matemática - Unidade 3"
                  value={titulo} onChange={(e) => setTitulo(e.target.value)}
                />
              </div>
            ) : (
              <div className="field">
                <select value={pastaExistente} onChange={(e) => setPastaExistente(e.target.value)}>
                  {erroTitulos ? (
                    <option value="">Não foi possível carregar - use &quot;Novo título&quot;</option>
                  ) : titulos === null ? (
                    <option value="">Carregando...</option>
                  ) : titulos.length === 0 ? (
                    <option value="">Nenhum título ainda pra esse aluno</option>
                  ) : (
                    <>
                      <option value="">Selecione o título</option>
                      {titulos.map((t) => <option key={t.pastaId} value={t.pastaId}>{t.titulo}</option>)}
                    </>
                  )}
                </select>
                <p className="card-subtitle" style={{ marginTop: 4 }}>
                  Use pra somar mais arquivos num título que já foi criado pra esse aluno, sem duplicar a pasta.
                </p>
              </div>
            )}

            <div className="field">
              <label htmlFor="registros-arquivos">
                Arquivo(s) - fotos, vídeos ou documentos{arquivos.length > 0 ? ` · ${arquivos.length} selecionado(s)` : ""}
              </label>
              <input
                ref={inputArquivos} type="file" id="registros-arquivos" multiple
                onChange={(e) => setArquivos([...(e.target.files ?? [])])}
              />
              <button type="button" className="btn-ghost camera-abrir-btn" onClick={tirarFotos} disabled={Boolean(enviando)}>
                📷 Ou tirar fotos agora
              </button>
              <p className="card-subtitle" style={{ marginTop: 4 }}>
                Todos os arquivos selecionados aqui vão pros registros do mesmo aluno. Pra outro aluno, faça um novo envio.
              </p>
            </div>
          </>
        )}

        {erro && <p className="error-message" role="alert">{erro}</p>}
        {sucesso && <p className="success-message" role="status">{sucesso}</p>}

        {aluno && (
          <button className="btn-primary" disabled={!podeEnviar} onClick={enviar}>
            {enviando || "Enviar"}
          </button>
        )}
      </section>
    </main>
  );
}

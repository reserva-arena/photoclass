"use client";

// Revisão: fotos que o reconhecimento não associou a nenhum aluno. Vários rostos pendentes
// da mesma imagem viram um grupo só, com uma checklist dos alunos que ainda faltam.

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, mensagemDe } from "@/lib/cliente/api";
import {
  copiarArquivo, definirEmailUsuario, excluirArquivo, garantirTokenAcesso, moverArquivo,
  obterOuCriarPasta, obterPastaDaTurma,
} from "@/lib/cliente/drive";
import { abrirLightbox, miniaturaUrl } from "@/lib/cliente/util";
import { avisarPendentesMudaram, useUsuario } from "@/componentes/UsuarioContexto";

type Pendente = {
  id: string; turma: string; atividade: string | null; grupoFotoId: string | null;
  driveFileId: string | null; drivePastaId: string | null;
};
type AlunoSimples = { id: string; nome: string };
type Dados = {
  pendentes: Pendente[];
  jaIdentificados: Record<string, AlunoSimples[]>;
  alunosPorTurma: Record<string, AlunoSimples[]>;
};
type Grupo = { chave: string; item: Pendente; fotos: Pendente[] };

export default function PaginaRevisao() {
  return (
    <Suspense fallback={<main className="app-main"><section className="card"><p className="card-subtitle">Carregando...</p></section></main>}>
      <Revisao />
    </Suspense>
  );
}

function Revisao() {
  const usuario = useUsuario();
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;
  const busca = useSearchParams();

  const [filtro, setFiltro] = useState(busca.get("turma") ?? "");
  const [dados, setDados] = useState<Dados | null>(null);
  const [turmasFiltro, setTurmasFiltro] = useState<string[]>([]);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState<Record<string, string[]>>({});
  const [ocupado, setOcupado] = useState<Record<string, string>>({});
  const [descartandoTodas, setDescartandoTodas] = useState("");

  useEffect(() => definirEmailUsuario(usuario.email), [usuario.email]);

  const carregar = useCallback(async () => {
    if (semTurma) return;
    try {
      const r = await api<Dados>(`/api/fotos/pendentes${filtro ? `?turma=${encodeURIComponent(filtro)}` : ""}`);
      setDados(r);
      if (!filtro) setTurmasFiltro(Object.keys(r.alunosPorTurma).sort());
      setErro("");
    } catch (e) {
      setErro(mensagemDe(e));
    }
  }, [filtro, semTurma]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Lista de turmas do filtro (a primeira carga já filtrada por ?turma= não traz todas).
  useEffect(() => {
    if (semTurma || !filtro || turmasFiltro.length) return;
    api<Dados>("/api/fotos/pendentes")
      .then((r) => setTurmasFiltro(Object.keys(r.alunosPorTurma).sort()))
      .catch(() => {});
  }, [filtro, semTurma, turmasFiltro.length]);

  const grupos = useMemo<Grupo[]>(() => {
    const mapa = new Map<string, Grupo>();
    for (const p of dados?.pendentes ?? []) {
      const chave = p.grupoFotoId || p.id; // fotos antigas sem grupo viram grupo de 1
      if (!mapa.has(chave)) mapa.set(chave, { chave, item: p, fotos: [] });
      mapa.get(chave)!.fotos.push(p);
    }
    return [...mapa.values()];
  }, [dados]);

  async function depoisDeMudar() {
    avisarPendentesMudaram();
    await carregar();
  }

  async function confirmar(grupo: Grupo) {
    const ids = marcados[grupo.chave] ?? [];
    const alunos = (dados?.alunosPorTurma[grupo.item.turma] ?? []).filter((a) => ids.includes(a.id));
    if (alunos.length === 0) {
      alert("Marque ao menos um aluno antes de confirmar.");
      return;
    }
    const { item, fotos } = grupo;
    try {
      const temDrive = Boolean(fotos[0]?.driveFileId && fotos[0]?.drivePastaId);
      let accessToken: string | null = null;
      let pastaTurma: string | null = null;
      if (temDrive) {
        setOcupado((o) => ({ ...o, [grupo.chave]: "Conectando ao Drive..." }));
        accessToken = await garantirTokenAcesso();
        pastaTurma = await obterPastaDaTurma(item.turma, accessToken);
      }
      const pastaDoAluno = async (nome: string) => {
        const pastaAluno = await obterOuCriarPasta(nome, pastaTurma!, accessToken!);
        return item.atividade ? obterOuCriarPasta(item.atividade, pastaAluno, accessToken!) : pastaAluno;
      };

      // Sem ambiguidade só quando é 1 pra 1 (em foto de grupo não dá pra saber quem é quem).
      const semAmbiguidade = alunos.length === 1 && fotos.length === 1;
      const total = Math.max(alunos.length, fotos.length);

      for (let i = 0; i < total; i++) {
        const aluno = alunos[i];
        const origem = fotos[i];
        setOcupado((o) => ({ ...o, [grupo.chave]: `Processando (${i + 1}/${total})...` }));

        if (aluno && origem) {
          // Caso normal: aproveita o arquivo já enviado, só muda de pasta.
          let novaPasta: string | undefined;
          if (temDrive && origem.driveFileId && origem.drivePastaId) {
            novaPasta = await pastaDoAluno(aluno.nome);
            await moverArquivo(origem.driveFileId, origem.drivePastaId, novaPasta, accessToken!);
          }
          await api(`/api/fotos/${origem.id}`, {
            method: "PATCH",
            body: { alunoId: aluno.id, drivePastaId: novaPasta, aprender: semAmbiguidade },
          });
        } else if (aluno && !origem) {
          // Mais alunos marcados do que rostos: cópia do arquivo na pasta do aluno.
          let copia: { id: string; webViewLink?: string } | null = null;
          let destino: string | null = null;
          if (temDrive) {
            destino = await pastaDoAluno(aluno.nome);
            copia = await copiarArquivo(fotos[0].driveFileId!, destino, `${aluno.nome}_${Date.now()}.jpg`, accessToken!);
          }
          await api(`/api/fotos/${fotos[0].id}/copia`, {
            body: { alunoId: aluno.id, driveFileId: copia?.id, driveViewLink: copia?.webViewLink, drivePastaId: destino },
          });
        } else if (!aluno && origem) {
          // Sobrou rosto sem aluno marcado: o arquivo é redundante.
          if (temDrive && origem.driveFileId) await excluirArquivo(origem.driveFileId, accessToken!);
          await api(`/api/fotos/${origem.id}`, { method: "DELETE" });
        }
      }
      setMarcados((m) => ({ ...m, [grupo.chave]: [] }));
    } catch (e) {
      console.error(e);
      alert(`Erro ao processar a foto no Drive:\n\n${mensagemDe(e)}`);
    } finally {
      setOcupado((o) => {
        const { [grupo.chave]: _, ...resto } = o;
        return resto;
      });
      await depoisDeMudar();
    }
  }

  async function descartarFotos(fotos: Pendente[], token: string | null) {
    for (const f of fotos) {
      if (f.driveFileId && token) await excluirArquivo(f.driveFileId, token);
      await api(`/api/fotos/${f.id}`, { method: "DELETE" });
    }
  }

  async function descartar(grupo: Grupo) {
    if (!confirm("Descartar esta foto? Essa ação não pode ser desfeita.")) return;
    try {
      setOcupado((o) => ({ ...o, [grupo.chave]: "Descartando..." }));
      const token = grupo.fotos.some((f) => f.driveFileId) ? await garantirTokenAcesso() : null;
      await descartarFotos(grupo.fotos, token);
    } catch (e) {
      alert(`Erro ao excluir a foto:\n\n${mensagemDe(e)}`);
    } finally {
      setOcupado((o) => {
        const { [grupo.chave]: _, ...resto } = o;
        return resto;
      });
      await depoisDeMudar();
    }
  }

  async function descartarTodas() {
    if (!grupos.length) return;
    if (!confirm(`Descartar TODAS as ${grupos.length} foto(s) pendente(s) desta lista? Essa ação não pode ser desfeita.`)) return;
    try {
      const precisaDrive = grupos.some((g) => g.fotos.some((f) => f.driveFileId));
      const token = precisaDrive ? await garantirTokenAcesso() : null;
      for (let i = 0; i < grupos.length; i++) {
        setDescartandoTodas(`Descartando (${i + 1}/${grupos.length})...`);
        try {
          await descartarFotos(grupos[i].fotos, token);
        } catch (e) {
          alert(`Erro ao descartar uma das fotos:\n\n${mensagemDe(e)}\n\nAs demais continuam sendo processadas.`);
        }
      }
    } catch (e) {
      alert(mensagemDe(e));
    } finally {
      setDescartandoTodas("");
      await depoisDeMudar();
    }
  }

  const total = dados?.pendentes.length ?? 0;
  const subtitulo = semTurma
    ? "Você ainda não tem nenhuma turma liberada."
    : erro
      ? "Não foi possível carregar."
      : !dados
        ? "Carregando..."
        : total === 0
          ? "Nenhuma foto pendente 🎉"
          : `${total} foto(s) aguardando identificação${grupos.length !== total ? ` (${grupos.length} imagem(ns))` : ""}`;

  return (
    <main className="app-main">
      <section className="card">
        <h2>Fotos aguardando identificação</h2>
        <p className="card-subtitle">{subtitulo}</p>

        <div className="field">
          <label htmlFor="turma-filtro">Filtrar por turma</label>
          <select id="turma-filtro" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            {semTurma ? (
              <option value="">Nenhuma turma liberada pra você</option>
            ) : (
              <>
                <option value="">{usuario.turmas === null ? "Todas as turmas" : "Todas as minhas turmas"}</option>
                {[...new Set([...turmasFiltro, ...(filtro ? [filtro] : [])])].sort().map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </>
            )}
          </select>
        </div>

        {grupos.length > 0 && (
          <button className="btn-ghost" style={{ marginBottom: 12 }} disabled={Boolean(descartandoTodas)} onClick={descartarTodas}>
            {descartandoTodas || `Descartar todas as fotos desta lista (${grupos.length})`}
          </button>
        )}

        <div className="results-list">
          {semTurma && <p className="empty-state">Fale com o administrador do PhotoClass.</p>}
          {erro && <p className="empty-state">Erro ao carregar a Revisão: {erro}. Tente atualizar a página.</p>}
          {dados && total === 0 && <p className="empty-state">Tudo revisado por aqui!</p>}

          {grupos.map((grupo) => {
            const { item, fotos, chave } = grupo;
            const jaIdentificados = dados?.jaIdentificados[item.grupoFotoId ?? ""] ?? [];
            const idsJa = new Set(jaIdentificados.map((a) => a.id));
            const opcoes = (dados?.alunosPorTurma[item.turma] ?? []).filter((a) => !idsJa.has(a.id));
            const semNinguem = opcoes.length === 0;
            const marcadosGrupo = marcados[chave] ?? [];
            const estado = ocupado[chave];

            return (
              <div className="result-item" key={chave}>
                <img
                  src={miniaturaUrl(item.id)} alt="Foto pendente" className="result-photo result-photo--grande js-abrir-foto"
                  onClick={() => abrirLightbox(miniaturaUrl(item.id))}
                />
                <div className="result-faces">
                  <span className="face-confidence">Turma: {item.turma}{item.atividade ? ` · ${item.atividade}` : ""}</span>
                  {jaIdentificados.length > 0 && (
                    <p className="card-subtitle" style={{ margin: "2px 0", color: "var(--color-teal)" }}>
                      ✓ Já identificado(s) nesta foto: {jaIdentificados.map((a) => a.nome).join(", ")}
                    </p>
                  )}
                  <p className="card-subtitle" style={{ margin: "2px 0" }}>
                    {semNinguem ? "" : "Tem mais alguém na foto? Marque quem falta."}
                  </p>
                  <div className="revisao-alunos-checklist">
                    {semNinguem ? (
                      <p className="card-subtitle">
                        {fotos.length > 1 ? `${fotos.length} rostos dessa foto não foram reconhecidos` : "Um rosto dessa foto não foi reconhecido"}.
                        Se não for de aluno, pode descartar sem risco - as demais identificações não são afetadas.
                      </p>
                    ) : (
                      opcoes.map((a) => (
                        <label className="revisao-aluno-opcao" key={a.id}>
                          <input
                            type="checkbox" checked={marcadosGrupo.includes(a.id)} disabled={Boolean(estado)}
                            onChange={(e) =>
                              setMarcados((m) => ({
                                ...m,
                                [chave]: e.target.checked ? [...marcadosGrupo, a.id] : marcadosGrupo.filter((x) => x !== a.id),
                              }))
                            }
                          />{" "}
                          {a.nome}
                        </label>
                      ))
                    )}
                  </div>
                  <div className="result-face">
                    {!semNinguem && (
                      <button className="btn-ghost" disabled={Boolean(estado)} onClick={() => confirmar(grupo)}>
                        {estado || "Confirmar"}
                      </button>
                    )}
                    <button className="btn-ghost" disabled={Boolean(estado)} onClick={() => descartar(grupo)}>
                      {semNinguem && estado ? estado : `Descartar${semNinguem ? ` (${fotos.length})` : ""}`}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}

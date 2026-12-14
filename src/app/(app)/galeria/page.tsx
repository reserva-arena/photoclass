"use client";

// Galeria: Turma > (Por Atividade: Mês > Atividade > Fotos) ou (Por Aluno: Aluno > Mês > Atividade > Fotos).
// Usa só os dados do banco (miniatura e link do Drive): rápido e sem precisar autorizar o Drive.

import { useMemo, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import { abrirLightbox, capaUrl, chaveDoMes, miniaturaUrl, nomeDoMes, separarDataEAtividade } from "@/lib/cliente/util";
import { useUsuario } from "@/componentes/UsuarioContexto";
import { TURMAS } from "@/lib/turmas";

type FotoGaleria = {
  id: string; alunoId: string | null; alunoNome: string | null; atividade: string | null;
  driveViewLink: string | null; drivePastaId: string | null;
};
type AlunoGaleria = { id: string; nome: string; atualizadoEm: string };
type Modo = "aluno" | "atividade";

const SEM_ATIVIDADE = "Sem atividade";

function agruparPorMes(fotos: FotoGaleria[]) {
  const mapa = new Map<string, { fotos: FotoGaleria[]; atividades: Set<string> }>();
  for (const f of fotos) {
    const mes = chaveDoMes(f.atividade);
    if (!mapa.has(mes)) mapa.set(mes, { fotos: [], atividades: new Set() });
    mapa.get(mes)!.fotos.push(f);
    if (f.atividade) mapa.get(mes)!.atividades.add(f.atividade);
  }
  return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

function agruparPorAtividade(fotos: FotoGaleria[]) {
  const mapa = new Map<string, FotoGaleria[]>();
  for (const f of fotos) {
    const chave = f.atividade || SEM_ATIVIDADE;
    if (!mapa.has(chave)) mapa.set(chave, []);
    mapa.get(chave)!.push(f);
  }
  return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

export default function Galeria() {
  const usuario = useUsuario();
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;
  const turmas = usuario.turmas === null ? TURMAS.map((t) => t.nome).sort() : [...usuario.turmas].sort();

  const [turma, setTurma] = useState("");
  const [modo, setModo] = useState<Modo>("atividade");
  const [dados, setDados] = useState<{ fotos: FotoGaleria[]; alunos: AlunoGaleria[] } | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aluno, setAluno] = useState<AlunoGaleria | null>(null);
  const [mes, setMes] = useState<string | null>(null);
  const [atividade, setAtividade] = useState<string | null>(null);

  async function escolherTurma(t: string) {
    setTurma(t);
    setAluno(null);
    setMes(null);
    setAtividade(null);
    setDados(null);
    setErro("");
    if (!t) return;
    setCarregando(true);
    try {
      setDados(await api(`/api/galeria?turma=${encodeURIComponent(t)}`));
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setCarregando(false);
    }
  }

  function trocarModo(novo: Modo) {
    if (novo === modo) return;
    setModo(novo);
    setAluno(null);
    setMes(null);
    setAtividade(null);
  }

  // Fotos no escopo atual (todas da turma, ou só do aluno aberto).
  const fotosEscopo = useMemo(() => {
    if (!dados) return [];
    return modo === "aluno" && aluno ? dados.fotos.filter((f) => f.alunoId === aluno.id) : dados.fotos;
  }, [dados, modo, aluno]);

  const naTela = (() => {
    if (!dados) return null;

    // ----- Fotos de uma atividade -----
    if (atividade) {
      const fotos = fotosEscopo.filter((f) => (f.atividade || SEM_ATIVIDADE) === atividade);
      const pastaId = modo === "aluno" ? fotos.find((f) => f.drivePastaId)?.drivePastaId : null;
      return (
        <>
          {pastaId && (
            <a href={`https://drive.google.com/drive/folders/${pastaId}`} target="_blank" rel="noopener" className="galeria-abrir-drive">
              📁 Abrir esta pasta no Google Drive (baixar tudo)
            </a>
          )}
          {fotos.map((f) => (
            <div className={`galeria-foto-wrapper${modo === "atividade" ? " galeria-foto-com-nome" : ""}`} key={f.id}>
              <img
                src={miniaturaUrl(f.id)} alt={`Foto de ${f.alunoNome || "aluno"}`} className="js-abrir-foto-galeria"
                loading="lazy" onClick={() => abrirLightbox(miniaturaUrl(f.id))}
              />
              {modo === "atividade" && <span className="galeria-foto-nome-tag">{f.alunoNome || "?"}</span>}
              {f.driveViewLink && (
                <a href={f.driveViewLink} target="_blank" rel="noopener" className="galeria-foto-drive-link">Abrir no Drive</a>
              )}
            </div>
          ))}
        </>
      );
    }

    // ----- Atividades de um mês -----
    if (mes) {
      const atividades = agruparPorAtividade(fotosEscopo.filter((f) => chaveDoMes(f.atividade) === mes));
      if (atividades.length === 0) return <p className="empty-state">Nenhuma foto identificada ainda nesse mês.</p>;
      return atividades.map(([nomeAtv, fotos]) => {
        const { dataFormatada, nome } = separarDataEAtividade(nomeAtv);
        const alunos = new Set(fotos.map((f) => f.alunoNome).filter(Boolean));
        return (
          <button type="button" className="galeria-card" key={nomeAtv} onClick={() => setAtividade(nomeAtv)}>
            <img src={miniaturaUrl(fotos[0].id)} alt={nomeAtv} className="galeria-card-capa" loading="lazy" />
            <div className="galeria-card-info">
              {dataFormatada && <span className="galeria-card-data">{dataFormatada}</span>}
              <span className="galeria-card-nome">{nome}</span>
              <span className="galeria-card-contagem">
                {fotos.length} foto(s){modo === "atividade" ? ` · ${alunos.size} aluno(s)` : ""}
              </span>
            </div>
          </button>
        );
      });
    }

    // ----- Alunos da turma (modo Por Aluno, nível 1) -----
    if (modo === "aluno" && !aluno) {
      if (dados.alunos.length === 0) return <p className="empty-state">Nenhum aluno cadastrado ainda nessa turma.</p>;
      return dados.alunos.map((a) => (
        <button type="button" className="galeria-card" key={a.id} onClick={() => setAluno(a)}>
          <img src={capaUrl(a.id, a.atualizadoEm)} alt={a.nome} className="galeria-card-capa" loading="lazy" />
          <div className="galeria-card-info">
            <span className="galeria-card-nome">{a.nome}</span>
          </div>
        </button>
      ));
    }

    // ----- Meses (da turma inteira ou do aluno) -----
    const meses = agruparPorMes(fotosEscopo);
    if (meses.length === 0) {
      return <p className="empty-state">{aluno ? "Nenhuma foto identificada ainda desse aluno." : "Nenhuma foto identificada ainda nessa turma."}</p>;
    }
    return meses.map(([chave, grupo]) => (
      <button type="button" className="galeria-card" key={chave} onClick={() => setMes(chave)}>
        <img src={miniaturaUrl(grupo.fotos[0].id)} alt={nomeDoMes(chave)} className="galeria-card-capa" loading="lazy" />
        <div className="galeria-card-info">
          <span className="galeria-card-nome">{nomeDoMes(chave)}</span>
          <span className="galeria-card-contagem">{grupo.atividades.size} atividade(s) · {grupo.fotos.length} foto(s)</span>
        </div>
      </button>
    ));
  })();

  const mostrarTrilha = Boolean(turma && dados && (modo === "atividade" || aluno));
  const nomeAtividade = atividade ? separarDataEAtividade(atividade).nome : "";

  return (
    <main className="app-main">
      <section className="card">
        <h2>Galeria</h2>
        <p className="card-subtitle">Veja as fotos organizadas por turma, atividade ou aluno</p>

        {mostrarTrilha && (
          <nav className="galeria-breadcrumb">
            <button onClick={() => { setAluno(null); setMes(null); setAtividade(null); }}>{turma}</button>
            {modo === "aluno" ? (
              <>
                {aluno && (<><span className="galeria-separador">›</span><button onClick={() => { setMes(null); setAtividade(null); }}>{aluno.nome}</button></>)}
                {mes && (<><span className="galeria-separador">›</span><button onClick={() => setAtividade(null)}>{nomeDoMes(mes)}</button></>)}
              </>
            ) : (
              <>
                <span className="galeria-separador">›</span>
                <button onClick={() => { setMes(null); setAtividade(null); }}>📅 Por Atividade</button>
                {mes && (<><span className="galeria-separador">›</span><button onClick={() => setAtividade(null)}>{nomeDoMes(mes)}</button></>)}
              </>
            )}
            {atividade && (<><span className="galeria-separador">›</span><span className="galeria-atual">{nomeAtividade}</span></>)}
          </nav>
        )}

        {semTurma ? (
          <p className="empty-state">Você ainda não tem nenhuma turma liberada. Fale com o administrador do PhotoClass.</p>
        ) : (
          <div className="field">
            <label htmlFor="galeria-turma-select">Turma</label>
            <select id="galeria-turma-select" value={turma} onChange={(e) => escolherTurma(e.target.value)}>
              <option value="">Selecione uma turma</option>
              {turmas.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        )}

        {turma && (
          <div className="field">
            <label>Ver</label>
            <div className="galeria-modo-toggle">
              <button type="button" className={`galeria-modo-btn${modo === "aluno" ? " galeria-modo-btn--ativo" : ""}`} onClick={() => trocarModo("aluno")}>
                👤 Por Aluno
              </button>
              <button type="button" className={`galeria-modo-btn${modo === "atividade" ? " galeria-modo-btn--ativo" : ""}`} onClick={() => trocarModo("atividade")}>
                📅 Por Atividade
              </button>
            </div>
          </div>
        )}

        <div className="galeria-grid">
          {carregando && <p className="empty-state">Carregando...</p>}
          {erro && <p className="empty-state">Erro ao carregar: {erro}. Tente atualizar a página.</p>}
          {naTela}
        </div>
      </section>
    </main>
  );
}

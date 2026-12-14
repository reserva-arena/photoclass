"use client";

// Cadastro de alunos: até 3 fotos de referência por aluno. As fotos pesadas ficam separadas
// no banco (só são lidas ao editar ou reconhecer rostos); a lista usa uma capa pequena.

import { useCallback, useEffect, useRef, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import { arquivoParaDataUrlReduzido, redimensionarDataUrl } from "@/lib/cliente/imagens";
import { capaUrl } from "@/lib/cliente/util";
import { useUsuario } from "@/componentes/UsuarioContexto";
import OpcoesTurmas from "@/componentes/SelectTurmas";

type Aluno = { id: string; nome: string; turma: string; totalFotos: number; atualizadoEm: string };
type Slot = { atual: string | null; arquivo: File | null; previa: string | null };

const SLOT_VAZIO: Slot = { atual: null, arquivo: null, previa: null };
const MAX_ARQUIVO = 5 * 1024 * 1024;

export default function Alunos() {
  const usuario = useUsuario();
  const semTurma = usuario.turmas !== null && usuario.turmas.length === 0;

  const [alunos, setAlunos] = useState<Aluno[] | null>(null);
  const [erroLista, setErroLista] = useState("");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [turma, setTurma] = useState("");
  const [slots, setSlots] = useState<Slot[]>([SLOT_VAZIO, SLOT_VAZIO, SLOT_VAZIO]);
  const [carregandoFotos, setCarregandoFotos] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const carregar = useCallback(async () => {
    if (semTurma) return;
    try {
      const r = await api<{ alunos: Aluno[] }>("/api/alunos");
      setAlunos(r.alunos);
      setErroLista("");
    } catch (e) {
      setErroLista(mensagemDe(e));
    }
  }, [semTurma]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function limparFormulario() {
    setEditandoId(null);
    setNome("");
    setTurma("");
    setSlots([SLOT_VAZIO, SLOT_VAZIO, SLOT_VAZIO]);
    inputsRef.current.forEach((i) => i && (i.value = ""));
  }

  async function editar(aluno: Aluno) {
    limparFormulario();
    setErro("");
    setSucesso("");
    setEditandoId(aluno.id);
    setNome(aluno.nome);
    setTurma(aluno.turma);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

    // Fotos de referência ficam separadas (mais pesadas): busca só agora.
    setCarregandoFotos(true);
    try {
      const { fotos } = await api<{ fotos: string[] }>(`/api/alunos/${aluno.id}/referencias`);
      setSlots([0, 1, 2].map((i) => ({ atual: fotos[i] ?? null, arquivo: null, previa: fotos[i] ?? null })));
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setCarregandoFotos(false);
    }
  }

  function escolherFoto(indice: number, arquivo: File | undefined) {
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = () =>
      setSlots((s) => s.map((slot, i) => (i === indice ? { ...slot, arquivo, previa: leitor.result as string } : slot)));
    leitor.readAsDataURL(arquivo);
  }

  async function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro("");
    setSucesso("");

    const primeiroOk = slots[0].arquivo || (editandoId && slots[0].atual);
    if (!nome.trim() || !turma || !primeiroOk) {
      setErro("Preencha nome, turma e ao menos a primeira foto de referência.");
      return;
    }
    if (slots.some((s) => s.arquivo && s.arquivo.size > MAX_ARQUIVO)) {
      setErro("Uma das fotos está muito grande (máx. 5MB antes da compressão).");
      return;
    }

    setSalvando(true);
    try {
      // Cada slot: arquivo novo (comprimido) ou, na edição, a foto que já estava ali.
      const fotos: string[] = [];
      for (const slot of slots) {
        if (slot.arquivo) fotos.push(await arquivoParaDataUrlReduzido(slot.arquivo, 640, 0.8));
        else if (editandoId && slot.atual) fotos.push(slot.atual);
      }
      const capa = await redimensionarDataUrl(fotos[0], 100, 0.6);
      const corpo = { nome: nome.trim(), turma, fotos, capa };

      if (editandoId) {
        await api(`/api/alunos/${editandoId}`, { method: "PUT", body: corpo });
        setSucesso(`${corpo.nome} atualizado(a) com sucesso!`);
      } else {
        await api("/api/alunos", { body: corpo });
        setSucesso(`${corpo.nome} cadastrado(a) com sucesso!`);
      }
      limparFormulario();
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e) || "Não foi possível salvar. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  async function remover(aluno: Aluno) {
    if (!confirm("Remover este aluno?")) return;
    try {
      if (editandoId === aluno.id) limparFormulario();
      await api(`/api/alunos/${aluno.id}`, { method: "DELETE" });
      await carregar();
    } catch (e) {
      alert(mensagemDe(e));
    }
  }

  const textoBotao = salvando
    ? editandoId ? "Salvando..." : "Cadastrando..."
    : editandoId ? "Salvar alterações" : "Cadastrar aluno";

  return (
    <main className="app-main">
      <section className="card" id="cadastro-card">
        <h2>{editandoId ? `Editando: ${nome}` : "Cadastrar aluno"}</h2>
        <p className="card-subtitle">Educação Infantil</p>

        {semTurma ? (
          <p className="empty-state">
            Você ainda não tem nenhuma turma liberada pra cadastrar alunos. Fale com o administrador do PhotoClass.
          </p>
        ) : (
          <form ref={formRef} onSubmit={salvar} noValidate>
            <div className="field">
              <label htmlFor="nome">Nome completo</label>
              <input
                type="text" id="nome" required placeholder="Ex: Maria Eduarda Silva"
                value={nome} onChange={(e) => setNome(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="turma">Turma</label>
              <select id="turma" required value={turma} onChange={(e) => setTurma(e.target.value)}>
                <option value="">Selecione a turma</option>
                <OpcoesTurmas filtro={usuario.turmas} />
              </select>
            </div>

            <div className="field">
              <label>Fotos de referência</label>
              <p className="card-subtitle" style={{ marginTop: -4, marginBottom: 10 }}>
                Quanto mais fotos (ângulos/expressões diferentes), melhor o reconhecimento
              </p>
              <div className="photo-tips">
                💡 <strong>Dicas rápidas:</strong> luz de frente pro rosto (nunca contra a luz), sem boné/óculos escuros,
                rosto bem visível e sem tremer a foto. Se puder, tire a 2ª e 3ª foto em momentos diferentes (outro dia
                ou outra luz).
              </div>
              <div className="photo-upload-multi">
                {slots.map((slot, i) => (
                  <div className="photo-slot" key={i}>
                    <div className="photo-preview">
                      {slot.previa ? (
                        <img src={slot.previa} alt={`Pré-visualização da foto ${i + 1}`} />
                      ) : (
                        <span className="photo-preview-placeholder">{carregandoFotos ? "Carregando..." : `Foto ${i + 1}`}</span>
                      )}
                    </div>
                    <span className="photo-slot-label">{i === 0 ? "Obrigatória" : "Opcional"}</span>
                    <input
                      type="file" accept="image/*"
                      ref={(el) => { inputsRef.current[i] = el; }}
                      onChange={(e) => escolherFoto(i, e.target.files?.[0])}
                    />
                  </div>
                ))}
              </div>
              {editandoId && (
                <p className="card-subtitle" style={{ marginTop: 6 }}>Deixe um slot em branco pra manter a foto atual dele</p>
              )}
            </div>

            {erro && <p className="error-message" role="alert">{erro}</p>}
            {sucesso && <p className="success-message" role="status">{sucesso}</p>}

            <div style={{ display: "flex", gap: 10 }}>
              <button type="submit" className="btn-primary" disabled={salvando || carregandoFotos}>
                <span>{textoBotao}</span>
              </button>
              {editandoId && (
                <button type="button" className="btn-ghost" onClick={() => { limparFormulario(); setErro(""); setSucesso(""); }}>
                  Cancelar edição
                </button>
              )}
            </div>
          </form>
        )}
      </section>

      <section className="card">
        <h2>Alunos cadastrados</h2>
        <p className="card-subtitle">
          {semTurma
            ? "Nenhuma turma liberada"
            : erroLista
              ? "Não foi possível carregar."
              : alunos === null
                ? "Carregando..."
                : `${alunos.length} aluno${alunos.length === 1 ? "" : "s"} cadastrado${alunos.length === 1 ? "" : "s"}`}
        </p>

        <div className="students-grid">
          {semTurma && (
            <p className="empty-state">Você ainda não tem nenhuma turma liberada. Fale com o administrador do PhotoClass.</p>
          )}
          {erroLista && <p className="empty-state">Erro ao carregar: {erroLista}. Tente atualizar a página.</p>}
          {alunos?.length === 0 && <p className="empty-state">Nenhum aluno cadastrado ainda.</p>}
          {alunos?.map((aluno) => (
            <div className="student-card" key={aluno.id}>
              <button className="student-edit" title="Editar aluno" onClick={() => editar(aluno)}>✎</button>
              <img src={capaUrl(aluno.id, aluno.atualizadoEm)} alt={`Foto de ${aluno.nome}`} className="student-photo" />
              <div className="student-info">
                <p className="student-name">{aluno.nome}</p>
                <p className="student-class">
                  {aluno.turma}
                  {aluno.totalFotos > 1 ? ` · ${aluno.totalFotos} fotos` : ""}
                </p>
              </div>
              <button className="student-delete" title="Remover aluno" onClick={() => remover(aluno)}>×</button>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

"use client";

// Só admin: cria o login da professora (senha inicial + troca obrigatória), define as turmas
// dela e libera o acesso à pasta de cada turma no Drive.

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import {
  adicionarMembroDriveCompartilhado, concederAcessoEditorPasta, esquecerPastasEmCache, excluirArquivo,
  garantirTokenAcessoComEscolhaDeConta, obterEmailAutorizado, obterOuCriarPasta, registrarPastaTurma,
} from "@/lib/cliente/drive";
import { modeloDaTurma, pastaRaizDaTurma } from "@/lib/drive-config";
import { turmasPorSegmento } from "@/lib/turmas";
import OpcoesTurmas from "@/componentes/SelectTurmas";

type Professora = { id: string; email: string; turmas: string[]; senhaTemporaria: boolean; ultimoAcesso: string | null };

export default function TelaProfessoras() {
  const [professoras, setProfessoras] = useState<Professora[] | null>(null);
  const [erroLista, setErroLista] = useState("");
  const [faltando, setFaltando] = useState<{ turma: string; emails: string[] }[]>([]);
  const [editando, setEditando] = useState<Professora | null>(null);
  const [email, setEmail] = useState("");
  const [turmas, setTurmas] = useState<string[]>([]);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [salvando, setSalvando] = useState("");
  const [statusAprendizado, setStatusAprendizado] = useState("");
  const [aprendendo, setAprendendo] = useState(false);
  const [turmaLimpar, setTurmaLimpar] = useState("");
  const [statusLimpar, setStatusLimpar] = useState("");
  const [limpando, setLimpando] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await api<{ professoras: Professora[] }>("/api/professoras");
      setProfessoras(r.professoras);
      setErroLista("");

      // Diagnóstico: turma liberada para alguém, mas sem o ID da pasta guardado no banco
      // (a professora levaria "File not found" no primeiro envio).
      const emUso = new Map<string, string[]>();
      r.professoras.forEach((p) => p.turmas.forEach((t) => emUso.set(t, [...(emUso.get(t) ?? []), p.email])));
      const { pastas } = await api<{ pastas: { turma: string }[] }>("/api/pastas-turma");
      const comPasta = new Set(pastas.map((p) => p.turma));
      setFaltando(
        [...emUso.entries()].filter(([t]) => !comPasta.has(t)).map(([turma, emails]) => ({ turma, emails })).sort((a, b) => a.turma.localeCompare(b.turma)),
      );
    } catch (e) {
      setErroLista(mensagemDe(e));
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  function limpar() {
    setEditando(null);
    setEmail("");
    setTurmas([]);
  }

  function editar(p: Professora) {
    setEditando(p);
    setEmail(p.email);
    setTurmas(p.turmas);
    setErro("");
    setSucesso("");
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function salvar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro("");
    setSucesso("");
    const emailFinal = (editando?.email ?? email).trim().toLowerCase();
    if (!emailFinal) return setErro("Informe o e-mail da professora.");
    if (turmas.length === 0) return setErro("Marque ao menos uma turma.");

    setSalvando("Abrindo autorização do Google...");
    try {
      // Autorização do Drive LOGO NO INÍCIO (o clique ainda está "fresco", o navegador não
      // bloqueia o popup) e SEMPRE com escolha de conta (evita autorizar com a conta errada).
      let accessToken: string;
      let contaUsada: string | null = null;
      try {
        accessToken = await garantirTokenAcessoComEscolhaDeConta();
        contaUsada = await obterEmailAutorizado(accessToken);
      } catch {
        throw new Error(
          "A janela de autorização do Google foi fechada ou bloqueada antes de você escolher uma conta. Tente de novo e conclua a escolha da conta no popup do Google.",
        );
      }

      setSalvando(editando ? "Salvando turmas..." : "Criando login...");
      const r = await api<{ criada: boolean; senhaInicial?: string }>("/api/professoras", { body: { email: emailFinal, turmas } });

      // Acesso ao Drive: no modelo "pasta-comum", só na pasta de cada turma dela.
      let erroDrive = "";
      try {
        const drivesFeitos = new Set<string>();
        for (const turma of turmas) {
          const raiz = pastaRaizDaTurma(turma);
          if (modeloDaTurma(turma) === "pasta-comum") {
            setSalvando(`Liberando acesso a ${turma}...`);
            const pastaTurma = await obterOuCriarPasta(turma, raiz, accessToken);
            await concederAcessoEditorPasta(pastaTurma, emailFinal, accessToken);
            await registrarPastaTurma(turma, pastaTurma); // é assim que ela acha a própria pasta
          } else if (!drivesFeitos.has(raiz)) {
            await adicionarMembroDriveCompartilhado(raiz, emailFinal, accessToken);
            drivesFeitos.add(raiz);
          }
        }
      } catch (e) {
        console.error("Erro ao dar acesso ao Drive:", e);
        erroDrive = mensagemDe(e);
      }

      const conta = contaUsada ? ` (conta usada: ${contaUsada})` : "";
      if (erroDrive) {
        setErro(
          `Turmas salvas e login pronto, mas não consegui liberar o acesso ao Drive automaticamente${conta}. ` +
            "Provavelmente essa conta não tem acesso à pasta raiz da escola no Drive - refaça e, na tela do Google, escolha a conta certa (a que tem acesso às pastas da escola). " +
            `Detalhe técnico: ${erroDrive}`,
        );
      } else {
        setSucesso(
          (r.criada
            ? `Tudo pronto! Login criado e acesso ao Drive concedido pra ${emailFinal}. Senha inicial: ${r.senhaInicial} - ela vai ser obrigada a trocar por uma senha própria no primeiro acesso.`
            : `Turmas e acesso ao Drive de ${emailFinal} atualizados com sucesso!`) + conta,
        );
      }
      limpar();
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setSalvando("");
    }
  }

  async function redefinirSenha(p: Professora) {
    if (!confirm(`Voltar a senha de ${p.email} para a senha inicial? Ela vai criar uma senha nova no próximo acesso.`)) return;
    try {
      const r = await api<{ senhaInicial: string }>(`/api/professoras/${p.id}/redefinir-senha`, { method: "POST" });
      alert(`Pronto. ${p.email} entra agora com a senha ${r.senhaInicial} e cria uma senha nova.`);
      await carregar();
    } catch (e) {
      alert(mensagemDe(e));
    }
  }

  async function remover(p: Professora) {
    if (!confirm(`Remover o acesso de ${p.email}? Ela deixa de ver qualquer turma até ser liberada de novo.`)) return;
    try {
      if (editando?.id === p.id) limpar();
      await api(`/api/professoras/${p.id}`, { method: "DELETE" });
      await carregar();
    } catch (e) {
      alert(mensagemDe(e));
    }
  }

  async function aprendizadoRetroativo() {
    setAprendendo(true);
    setStatusAprendizado("Buscando fotos já confirmadas e aprendendo... (pode levar alguns minutos)");
    try {
      const r = await api<{ processadas: number; imagens: number }>("/api/admin/aprendizado-retroativo", { method: "POST" });
      setStatusAprendizado(
        `✅ Concluído! ${r.processadas} foto(s) usada(s) como referência extra (de ${r.imagens} imagem(ns) confirmada(s) no total - o restante tinha mais de 1 pessoa na mesma foto, então foi pulado por segurança).`,
      );
    } catch (e) {
      setStatusAprendizado(`Erro: ${mensagemDe(e)}`);
    } finally {
      setAprendendo(false);
    }
  }

  async function limparTurma() {
    const turma = turmaLimpar;
    if (!turma) return alert("Selecione uma turma primeiro.");
    const confirmacao = prompt(
      `Isso vai APAGAR PRA SEMPRE todos os alunos, fotos e a pasta do Drive da turma "${turma}".\n\nPra confirmar, digite o nome da turma exatamente: ${turma}`,
    );
    if (confirmacao !== turma) return alert("Cancelado (o texto digitado não bateu com o nome da turma).");

    setLimpando(true);
    try {
      // 1. Pasta inteira da turma no Drive (leva junto alunos, atividades e fotos).
      setStatusLimpar("Conectando ao Drive (escolha a conta com acesso à pasta raiz)...");
      const token = await garantirTokenAcessoComEscolhaDeConta();
      const pasta = await obterOuCriarPasta(turma, pastaRaizDaTurma(turma), token);
      setStatusLimpar("Apagando pasta no Drive...");
      await excluirArquivo(pasta, token);
      esquecerPastasEmCache();

      // 2. Banco: fotos, registros e alunos da turma.
      setStatusLimpar("Apagando alunos e fotos no banco de dados...");
      const r = await api<{ alunos: number; fotos: number }>("/api/admin/limpar-turma", { body: { turma, confirmacao } });
      setStatusLimpar(`✅ Turma "${turma}" limpa! ${r.alunos} aluno(s) e ${r.fotos} foto(s) removidos, pasta do Drive apagada.`);
      setTurmaLimpar("");
      await carregar();
    } catch (e) {
      setStatusLimpar(`Erro: ${mensagemDe(e)}`);
    } finally {
      setLimpando(false);
    }
  }

  return (
    <main className="app-main">
      <section className="card">
        <h2>{editando ? `Editando turmas de: ${editando.email}` : "Liberar turma(s) para uma professora"}</h2>
        <p className="card-subtitle">O login é criado automaticamente, com a senha inicial (troca obrigatória no primeiro acesso)</p>

        <form ref={formRef} onSubmit={salvar} noValidate>
          <div className="field">
            <label htmlFor="email-input">E-mail da professora</label>
            <input
              type="email" id="email-input" placeholder="fulana@colegioarena.com.br" disabled={Boolean(editando)}
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Turmas que ela pode acessar</label>
            <div className="turmas-checklist">
              {turmasPorSegmento().map((g) => (
                <Fragment key={g.segmento}>
                  <p className="turmas-checklist-group-label">{g.nome}</p>
                  {g.turmas.map((t) => (
                    <label className="turmas-checklist-option" key={t.nome}>
                      <input
                        type="checkbox" checked={turmas.includes(t.nome)}
                        onChange={(e) => setTurmas((atual) => (e.target.checked ? [...atual, t.nome] : atual.filter((x) => x !== t.nome)))}
                      />{" "}
                      {t.nome}
                    </label>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>

          {erro && <p className="error-message" role="alert">{erro}</p>}
          {sucesso && <p className="success-message" role="status">{sucesso}</p>}

          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="btn-primary" disabled={Boolean(salvando)}>
              <span>{salvando || (editando ? "Salvar alterações" : "Salvar")}</span>
            </button>
            {editando && (
              <button type="button" className="btn-ghost" onClick={() => { limpar(); setErro(""); setSucesso(""); }}>
                Cancelar edição
              </button>
            )}
          </div>
        </form>
      </section>

      {faltando.length > 0 && (
        <section className="card">
          <h2>⚠️ Turmas sem pasta configurada</h2>
          <p className="card-subtitle">
            {faltando.length} turma(s) já liberada(s) pra alguma professora, mas ainda sem o ID da pasta salvo no banco.
            Isso vai dar erro &quot;File not found&quot; na primeira vez que ela tentar subir fotos. Basta editar e salvar de
            novo (sem mudar nada) o cadastro de qualquer uma das professoras listadas pra corrigir.
          </p>
          <div className="results-list">
            {faltando.map((f) => {
              const professora = professoras?.find((p) => p.email === f.emails[0]);
              return (
                <div className="professor-item" key={f.turma}>
                  <div>
                    <p className="professor-email">{f.turma}</p>
                    <p className="professor-turmas">Professora(s): {f.emails.join(", ")}</p>
                  </div>
                  <div className="professor-actions">
                    {professora && (
                      <button type="button" className="btn-ghost" onClick={() => editar(professora)}>Editar {f.emails[0]}</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <h2>Professoras cadastradas</h2>
        <p className="card-subtitle">
          {erroLista ? "Não foi possível carregar." : professoras === null ? "Carregando..." : `${professoras.length} professora${professoras.length === 1 ? "" : "s"}`}
        </p>
        <div className="results-list">
          {erroLista && <p className="empty-state">{erroLista}</p>}
          {professoras?.length === 0 && <p className="empty-state">Nenhuma professora com turma liberada ainda.</p>}
          {professoras?.map((p) => (
            <div className="professor-item" key={p.id}>
              <div>
                <p className="professor-email">{p.email}</p>
                <p className="professor-turmas">
                  {p.turmas.join(", ") || "Nenhuma turma"}
                  {p.senhaTemporaria ? " · ainda não criou a própria senha" : ""}
                </p>
              </div>
              <div className="professor-actions">
                <button className="btn-ghost" onClick={() => redefinirSenha(p)}>Redefinir senha</button>
                <button className="btn-ghost" onClick={() => editar(p)}>Editar</button>
                <button className="btn-ghost" onClick={() => remover(p)}>Remover</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Manutenção</h2>
        <p className="card-subtitle">
          Aprendizado retroativo: passa pelas fotos já confirmadas (só as sem ambiguidade - 1 pessoa só na foto) e guarda
          como referência extra do aluno, melhorando o reconhecimento com base no que já foi usado até aqui.
        </p>
        <button className="btn-ghost" disabled={aprendendo} onClick={aprendizadoRetroativo}>🧠 Rodar aprendizado retroativo</button>
        <p className="card-subtitle" style={{ marginTop: 10 }}>{statusAprendizado}</p>

        <hr style={{ margin: "20px 0", border: "none", borderTop: "1px solid var(--color-border)" }} />

        <p className="card-subtitle" style={{ color: "var(--color-red)", fontWeight: 600 }}>
          ⚠️ Zona de risco: apaga alunos, fotos e pastas do Drive de uma turma inteira. Não dá pra desfazer.
        </p>
        <div className="field">
          <label htmlFor="limpar-turma-select">Limpar turma de teste</label>
          <select id="limpar-turma-select" value={turmaLimpar} onChange={(e) => setTurmaLimpar(e.target.value)}>
            <option value="">Selecione a turma pra limpar</option>
            <OpcoesTurmas filtro={null} />
          </select>
        </div>
        <button
          className="btn-ghost" style={{ borderColor: "var(--color-red)", color: "var(--color-red)" }}
          disabled={limpando} onClick={limparTurma}
        >
          🗑️ Limpar turma selecionada
        </button>
        <p className="card-subtitle" style={{ marginTop: 10 }}>{statusLimpar}</p>
      </section>
    </main>
  );
}

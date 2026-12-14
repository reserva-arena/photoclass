// Lista oficial de turmas (cadastro de alunos, liberação de professoras, Galeria).
// Pra adicionar ou remover uma turma, é só editar esta lista.

export type Segmento = "anosIniciais" | "fundamental1";
export type Turma = { nome: string; segmento: Segmento };

export const TURMAS: Turma[] = [
  // Educação Infantil (Anos Iniciais)
  { nome: "Inf. 2A Mat", segmento: "anosIniciais" },
  { nome: "Inf. 2B Mat", segmento: "anosIniciais" },
  { nome: "Inf. 3A Mat", segmento: "anosIniciais" },
  { nome: "Inf. 3B Mat", segmento: "anosIniciais" },
  { nome: "Inf. 4A Mat", segmento: "anosIniciais" },
  { nome: "Inf. 4B Mat", segmento: "anosIniciais" },
  { nome: "Inf. 5A Mat", segmento: "anosIniciais" },
  { nome: "Inf. 5B Mat", segmento: "anosIniciais" },
  { nome: "Inf. 5C Mat", segmento: "anosIniciais" },
  { nome: "Inf. 1A Vesp", segmento: "anosIniciais" },
  { nome: "Inf. 2A Vesp", segmento: "anosIniciais" },
  { nome: "Inf. 3A Vesp", segmento: "anosIniciais" },
  { nome: "Inf. 4A Vesp", segmento: "anosIniciais" },
  { nome: "Inf. 4B Vesp", segmento: "anosIniciais" },
  { nome: "Inf. 5A Vesp", segmento: "anosIniciais" },

  // Fundamental 1
  { nome: "1º Ano A", segmento: "fundamental1" },
  { nome: "1º Ano B", segmento: "fundamental1" },
  { nome: "1º Ano C", segmento: "fundamental1" },
  { nome: "2º Ano A", segmento: "fundamental1" },
  { nome: "2º Ano B", segmento: "fundamental1" },
  { nome: "2º Ano C", segmento: "fundamental1" },
  { nome: "3º Ano A", segmento: "fundamental1" },
  { nome: "3º Ano B", segmento: "fundamental1" },
  { nome: "3º Ano C", segmento: "fundamental1" },
  { nome: "4º Ano A", segmento: "fundamental1" },
  { nome: "4º Ano B", segmento: "fundamental1" },
  { nome: "4º Ano C", segmento: "fundamental1" },
  { nome: "4º Ano D", segmento: "fundamental1" },
  { nome: "5º Ano A", segmento: "fundamental1" },
  { nome: "5º Ano B", segmento: "fundamental1" },
  { nome: "5º Ano C", segmento: "fundamental1" },
  { nome: "5º Ano D", segmento: "fundamental1" },
  { nome: "5º Ano E", segmento: "fundamental1" },

  // Integral (período estendido) - turmas separadas das regulares
  { nome: "Integral 1º Ano", segmento: "fundamental1" },
  { nome: "Integral 2º e 3º Ano", segmento: "fundamental1" },
  { nome: "Integral 4º e 5º Ano", segmento: "fundamental1" }
];

export const NOMES_SEGMENTO: Record<string, string> = {
  anosIniciais: "Educação Infantil",
  fundamental1: "Fundamental 1"
};

export function segmentoDaTurma(turma: string): Segmento | null {
  return TURMAS.find((t) => t.nome === turma)?.segmento ?? null;
}

export function turmaExiste(turma: string): boolean {
  return TURMAS.some((t) => t.nome === turma);
}

/** Turmas agrupadas por segmento, na ordem da lista (para selects com optgroup). */
export function turmasPorSegmento(filtro: string[] | null = null) {
  const grupos = new Map<string, Turma[]>();
  for (const t of TURMAS) {
    if (filtro && !filtro.includes(t.nome)) continue;
    if (!grupos.has(t.segmento)) grupos.set(t.segmento, []);
    grupos.get(t.segmento)!.push(t);
  }
  return [...grupos.entries()].map(([segmento, turmas]) => ({
    segmento,
    nome: NOMES_SEGMENTO[segmento] || segmento,
    turmas,
  }));
}

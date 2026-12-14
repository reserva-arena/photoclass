"use client";

import { turmasPorSegmento } from "@/lib/turmas";

/** Opções de turma agrupadas por segmento (filtro = turmas liberadas; null = todas). */
export default function OpcoesTurmas({ filtro }: { filtro: string[] | null }) {
  return (
    <>
      {turmasPorSegmento(filtro).map((g) => (
        <optgroup key={g.segmento} label={g.nome}>
          {g.turmas.map((t) => (
            <option key={t.nome} value={t.nome}>{t.nome}</option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

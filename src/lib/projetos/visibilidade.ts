/**
 * Projetos que o docente vê (D-27): os que coordena e os em que participa. Edita e apaga só os que
 * coordena (ver `podeEditarRegistro`). Docente sem cadastro vinculado não vê nenhum.
 * Restrição de interface (P-20).
 */
export function projetosVisiveisAoDocente<T extends { id: number; coordenador_id?: number | null }>(
  projetos: T[],
  docenteId: number | null | undefined,
  participacoes: Array<{ projeto_id: number; docente_id: number }>,
): T[] {
  if (!docenteId) return []
  const eu = Number(docenteId)
  const idsOndeParticipo = new Set(
    participacoes.filter((p) => Number(p.docente_id) === eu).map((p) => Number(p.projeto_id)),
  )
  return projetos.filter(
    (p) => Number(p.coordenador_id) === eu || idsOndeParticipo.has(Number(p.id)),
  )
}

export interface ContextoVinculoProjeto {
  /** Docentes cujos projetos interessam: o docente logado e os autores já marcados no registro. */
  docentesIds: Array<number | null | undefined>
  participacoes: Array<{ projeto_id: number; docente_id: number }>
  /** Projeto já gravado no registro: sempre entra na lista, para o valor não ficar em branco. */
  projetoAtualId?: number | null
  /** Docente vê só os projetos relevantes; coordenação vê todos, com os relevantes primeiro. */
  restringir: boolean
}

/**
 * Projetos oferecidos no campo "Projeto de pesquisa vinculado" de publicações, patentes, orientações
 * etc. (H-34). Antes o campo listava TODOS os projetos do programa, o que confunde o docente.
 *
 * - Relevantes: os que algum dos docentes do registro coordena ou em que participa (D-27).
 * - Docente (`restringir`): só os relevantes, mais o projeto já gravado no registro.
 * - Coordenação: todos, com os relevantes primeiro (cada grupo em ordem alfabética).
 */
export function projetosParaVinculo<
  T extends { id: number; titulo?: string | null; coordenador_id?: number | null },
>(projetos: T[], contexto: ContextoVinculoProjeto): T[] {
  const idsRelevantes = new Set<number>()
  for (const docenteId of contexto.docentesIds) {
    for (const p of projetosVisiveisAoDocente(projetos, docenteId, contexto.participacoes)) {
      idsRelevantes.add(Number(p.id))
    }
  }
  const atual = contexto.projetoAtualId ? Number(contexto.projetoAtualId) : null
  const porTitulo = (a: T, b: T) =>
    String(a.titulo ?? '').localeCompare(String(b.titulo ?? ''), 'pt-BR')

  const relevantes = projetos
    .filter((p) => idsRelevantes.has(Number(p.id)) || (atual !== null && Number(p.id) === atual))
    .sort(porTitulo)
  if (contexto.restringir) return relevantes

  const idsRelevantesOuAtual = new Set(relevantes.map((p) => Number(p.id)))
  const demais = projetos.filter((p) => !idsRelevantesOuAtual.has(Number(p.id))).sort(porTitulo)
  return [...relevantes, ...demais]
}

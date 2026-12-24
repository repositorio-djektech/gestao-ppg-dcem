/**
 * Vínculos já gravados, postos no formulário ao abrir a edição de um projeto. Sem isso, salvar sem
 * mexer num campo grava a lista vazia e apaga os vínculos.
 *
 * Lista que ainda não carregou (`null`) fica fora do formulário: campo ausente = não mexer no banco.
 */
export interface VinculosGravados {
  participantes: Array<{ projeto_id: number; docente_id: number; papel?: string | null }> | null
  discentes: Array<{ projeto_id: number; discente_id: number; papel?: string | null }> | null
  iniciacoes: Array<{ id: number; projeto_id?: number | null }> | null
  pesquisadores: Array<{ projeto_id: number; pesquisador_id: number }> | null
}

export function formularioDoProjeto<T extends { id: number; coordenador_id?: number | null }>(
  projeto: T,
  gravados: VinculosGravados,
): Record<string, any> {
  const id = Number(projeto.id)
  const doProjeto = <V extends { projeto_id?: number | null }>(lista: V[]) =>
    lista.filter((v) => Number(v.projeto_id) === id)
  const form: Record<string, any> = { ...projeto }
  const coordId = Number(projeto.coordenador_id) || null

  if (gravados.participantes) {
    const lista = doProjeto(gravados.participantes).map((p) => ({
      docente_id: Number(p.docente_id),
      // projetos_pesquisa.coordenador_id é a referência: só um coordenador
      papel: (coordId ? Number(p.docente_id) === coordId : p.papel?.toLowerCase() === 'coordenador')
        ? 'coordenador'
        : 'participante',
    }))
    if (coordId && !lista.some((p) => p.docente_id === coordId)) {
      lista.unshift({ docente_id: coordId, papel: 'coordenador' })
    }
    form.participantes_docentes = lista
  }
  if (gravados.discentes) {
    form.discentes_vinculados = doProjeto(gravados.discentes).map((d) => ({
      discente_id: Number(d.discente_id),
      papel: d.papel || 'participante',
    }))
  }
  if (gravados.iniciacoes) {
    form.iniciacoes_vinculadas_ids = doProjeto(gravados.iniciacoes).map((ic) => Number(ic.id))
  }
  if (gravados.pesquisadores) {
    form.pesquisadores_vinculados_ids = doProjeto(gravados.pesquisadores).map((p) =>
      Number(p.pesquisador_id),
    )
  }
  return form
}

/**
 * Projeto em uma ou mais linhas de pesquisa (D-50, H-39). Funções puras do vínculo N:N
 * `projetos_linhas`, usadas pela tela de Projetos e pelo serviço.
 */
export interface VinculoProjetoLinha {
  projeto_id: number
  linha_id: number
}

function idsUnicos(ids: Array<number | string | null | undefined>): number[] {
  const vistos = new Set<number>()
  for (const bruto of ids) {
    const n = Number(bruto)
    if (Number.isFinite(n) && n > 0) vistos.add(n)
  }
  return [...vistos]
}

/** Ids das linhas de um projeto, sem repetição. */
export function linhasDoProjeto(vinculos: VinculoProjetoLinha[], projetoId: number | string) {
  const alvo = Number(projetoId)
  return idsUnicos(vinculos.filter((v) => Number(v.projeto_id) === alvo).map((v) => v.linha_id))
}

/** O que inserir e o que remover para o projeto ficar com exatamente as linhas desejadas. */
export function diferencaDeLinhas(
  atuais: Array<number | string>,
  desejadas: Array<number | string>,
): { inserir: number[]; remover: number[] } {
  const a = idsUnicos(atuais)
  const d = idsUnicos(desejadas)
  return {
    inserir: d.filter((id) => !a.includes(id)),
    remover: a.filter((id) => !d.includes(id)),
  }
}

/** Nomes das linhas na ordem alfabética; id sem linha cadastrada é ignorado. */
export function nomesDasLinhas(ids: number[], nomePorId: Record<string, string>): string[] {
  return ids
    .map((id) => nomePorId[String(id)])
    .filter((nome): nome is string => Boolean(nome))
    .sort((x, y) => x.localeCompare(y, 'pt-BR'))
}

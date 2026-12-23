/** Busca geral do header: pessoas (docentes e discentes) pelo nome, sem acento nem caixa. */
export type TipoPessoa = 'docente' | 'discente' | 'pesquisador'

export interface PessoaBusca {
  id: number
  nome: string
  tipo: TipoPessoa
}

export function normalizarBusca(texto: string | null | undefined): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Filtra as pessoas pelo termo (todas as palavras digitadas devem aparecer no nome). Quem começa com
 * o termo vem primeiro; depois, ordem alfabética. Termo com menos de 2 letras não busca.
 */
export function buscarPessoas(
  pessoas: PessoaBusca[],
  termo: string,
  limitePorTipo = 6,
): PessoaBusca[] {
  const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean)
  if (palavras.join('').length < 2) return []
  const completo = palavras.join(' ')

  const achadas = pessoas
    .map((p) => ({ p, nome: normalizarBusca(p.nome) }))
    .filter(({ nome }) => palavras.every((w) => nome.includes(w)))
    .sort((a, b) => {
      const ia = a.nome.startsWith(completo) ? 0 : 1
      const ib = b.nome.startsWith(completo) ? 0 : 1
      return ia - ib || a.p.nome.localeCompare(b.p.nome, 'pt-BR')
    })
    .map(({ p }) => p)

  const contagem: Record<TipoPessoa, number> = { docente: 0, discente: 0, pesquisador: 0 }
  return achadas.filter((p) => ++contagem[p.tipo] <= limitePorTipo)
}

/** Rota para a qual a pessoa escolhida leva; a tela abre já filtrada pelo nome (`busca`). */
export function rotaDaPessoa(pessoa: PessoaBusca): string {
  const base =
    pessoa.tipo === 'docente'
      ? '/docentes'
      : pessoa.tipo === 'pesquisador'
        ? '/pesquisadores'
        : '/discentes'
  return `${base}?busca=${encodeURIComponent(pessoa.nome)}`
}

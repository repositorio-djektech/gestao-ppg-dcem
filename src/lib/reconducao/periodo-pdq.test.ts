import { describe, it, expect } from 'vitest'
import { avaliarDocente, consolidarAvaliacaoReconducao, janelaPdq } from './calculo'
import { validarNotaCorte } from '@/services/notas-corte'

const docente = { id: 1, nome: 'Maria Silva Santos', categoria: 'permanente' } as any
const artigo = (id: number, ano: number) => ({
  id,
  ano,
  titulo: `Artigo ${id}`,
  autores: 'Maria Silva Santos',
  estrato_qualis: 'A1',
  tipo_producao: 'periodico',
})
const base = {
  orientacoes: [],
  disciplinas: [],
  projetos: [
    { id: 1, inicio: '2022', fim: '2022', financiamento: true, coordenador_id: 1 },
  ] as any[],
  participantesProjetos: [],
  publicacoes: [artigo(1, 2022), artigo(2, 2026)] as any[],
}
const consolidar = (extra: Record<string, any> = {}) =>
  consolidarAvaliacaoReconducao({
    docentes: [docente],
    ...base,
    anoAvaliacao: 2026,
    anoInicio: 2022,
    anoFim: 2025,
    ...extra,
  })

describe('Período do PDQ (H-45, D-58)', () => {
  it('padrão: a partir de 2026 inclui o ano da avaliação; antes, os 4 anos anteriores', () => {
    expect(janelaPdq(2026)).toMatchObject({ anoInicio: 2023, anoFim: 2026 })
    expect(janelaPdq(2027)).toMatchObject({ anoInicio: 2024, anoFim: 2027 })
    expect(janelaPdq(2025)).toMatchObject({ anoInicio: 2021, anoFim: 2024 })
    expect(janelaPdq(2026, { pdq_ano_inicio: 2022, pdq_ano_fim: 2025 })).toMatchObject({
      anoInicio: 2022,
      anoFim: 2025,
    })
  })

  it('só o PDQ usa o período: o critério III segue a janela dos 4 anos anteriores', () => {
    const [a] = consolidar().avaliacoes
    expect(a.criterio_iii.atendido).toBe(true)
    expect(a.publicacoes_pendentes.map((p: any) => p.id)).toEqual([2])
  })

  it('período cadastrado para o ano muda o que entra no PDQ', () => {
    const r = consolidar({
      periodosPdqPorAno: { 2026: { pdq_ano_inicio: 2022, pdq_ano_fim: 2022 } },
    })
    expect(r.avaliacao).toMatchObject({ pdq_ano_inicio: 2022, pdq_ano_fim: 2022 })
    expect(r.avaliacoes[0].publicacoes_pendentes.map((p: any) => p.id)).toEqual([1])
  })

  it('sem período próprio, avaliarDocente usa a janela informada', () => {
    const a = avaliarDocente({ docente, ...base, anoInicio: 2022, anoFim: 2025 })
    expect(a.publicacoes_pendentes.map((p: any) => p.id)).toEqual([1])
  })

  it('recusa período incompleto ou invertido', () => {
    expect(validarNotaCorte(2026, 1, 2023, 2026)).toBeNull()
    expect(validarNotaCorte(2026, 1, 2023, null)).toBeTruthy()
    expect(validarNotaCorte(2026, 1, 2026, 2023)).toBeTruthy()
  })
})

/**
 * D-55: a supervisão de pesquisador (pós-doutorado) não é orientação de discente e não conta em
 * ORI, ATD, SO, PSA e DP4A.
 */
import { describe, it, expect } from 'vitest'
import { calcularTodosIndicadores } from './indicadores'
import type { DadosEntradaIndicadores } from './types'

const doc = (id: number, nome: string) =>
  ({ id, nome, categoria: 'permanente', jdp: false, indice_h: 10 }) as any

function dados(extra: Partial<DadosEntradaIndicadores>): DadosEntradaIndicadores {
  return {
    anoReferencia: 2026,
    anoInicio: 2025,
    anoFim: 2028,
    docentes: [doc(1, 'Docente Um'), doc(2, 'Docente Dois'), doc(3, 'Docente Tres')],
    orientacoes: [],
    disciplinas: [],
    projetos: [],
    projetosParticipantes: [],
    publicacoes: [],
    publicacoesDocentes: [],
    publicacoesCoautores: [],
    patentes: [],
    egressos: [],
    discentes: [],
    iniciacoesCientificas: [],
    ...extra,
  }
}

const ind = (rel: ReturnType<typeof calcularTodosIndicadores>, codigo: string) =>
  rel.todosIndicadores.find((i) => i.codigo === codigo)!

const emAndamento = (id: number, docente_id: number, tipo: string, extra: object = {}) =>
  ({
    id,
    docente_id,
    discente_id: id + 100,
    tipo,
    status: 'em_andamento',
    inicio: '2025-02',
    fim: '',
    flag_orientador_principal: true,
    ...extra,
  }) as any

describe('SO: supervisão de pesquisador não é orientação do programa (D-55)', () => {
  it('só pós-doutorado em andamento: SO indefinido', () => {
    const rel = calcularTodosIndicadores(
      dados({
        orientacoes: [emAndamento(1, 1, 'Pós-Doutorado', { discente_id: null, pesquisador_id: 7 })],
      }),
    )
    expect(ind(rel, 'SO').anos?.[2026].status).toBe('indefinido')
  })

  it('pós-doutorado junto com 1 mestrado: só o mestrado conta (1 de 3 DP)', () => {
    const rel = calcularTodosIndicadores(
      dados({
        orientacoes: [
          emAndamento(1, 2, 'Pós-Doutorado', { discente_id: null, pesquisador_id: 7 }),
          emAndamento(2, 1, 'Mestrado'),
        ],
      }),
    )
    expect(ind(rel, 'SO').anos?.[2026].valorCalculado).toBe(33.33)
  })

  it('o vínculo com pesquisador basta, mesmo que o tipo venha diferente', () => {
    const rel = calcularTodosIndicadores(
      dados({
        orientacoes: [emAndamento(1, 1, 'Doutorado', { discente_id: null, pesquisador_id: 7 })],
      }),
    )
    expect(ind(rel, 'SO').anos?.[2026].status).toBe('indefinido')
  })
})

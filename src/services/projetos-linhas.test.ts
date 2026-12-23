import { describe, it, expect, vi, beforeEach } from 'vitest'

// Dados 100% fictícios. Banco simulado: guarda os vínculos e registra o que foi inserido/removido.
const estado = vi.hoisted(() => ({
  vinculos: [] as { projeto_id: number; linha_id: number }[],
  inseridos: [] as { projeto_id: number; linha_id: number }[],
  removidos: [] as number[],
  falharEm: null as null | 'select' | 'delete' | 'insert',
}))

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_c: string, projetoId: number) =>
          Promise.resolve(
            estado.falharEm === 'select'
              ? { data: null, error: new Error('falha ao ler') }
              : {
                  data: estado.vinculos.filter((v) => v.projeto_id === projetoId),
                  error: null,
                },
          ),
      }),
      delete: () => ({
        eq: () => ({
          in: (_c: string, ids: number[]) => {
            estado.removidos.push(...ids)
            return Promise.resolve({
              error: estado.falharEm === 'delete' ? new Error('falha ao apagar') : null,
            })
          },
        }),
      }),
      insert: (rows: { projeto_id: number; linha_id: number }[]) => {
        estado.inseridos.push(...rows)
        return Promise.resolve({
          error: estado.falharEm === 'insert' ? new Error('falha ao inserir') : null,
        })
      },
    }),
  },
}))

import { sincronizarLinhasDoProjeto } from './projetos-pesquisa'

beforeEach(() => {
  estado.vinculos = [
    { projeto_id: 1, linha_id: 10 },
    { projeto_id: 1, linha_id: 11 },
    { projeto_id: 2, linha_id: 12 },
  ]
  estado.inseridos = []
  estado.removidos = []
  estado.falharEm = null
})

describe('H-39 — sincronizarLinhasDoProjeto', () => {
  it('insere só as linhas novas e remove só as desmarcadas', async () => {
    await sincronizarLinhasDoProjeto(1, [11, 13, 14])
    expect(estado.inseridos).toEqual([
      { projeto_id: 1, linha_id: 13 },
      { projeto_id: 1, linha_id: 14 },
    ])
    expect(estado.removidos).toEqual([10])
  })

  it('não grava nada quando as linhas não mudaram', async () => {
    await sincronizarLinhasDoProjeto('1', ['10', '11'])
    expect(estado.inseridos).toEqual([])
    expect(estado.removidos).toEqual([])
  })

  it('lista vazia remove todas as linhas do projeto, sem tocar em outro projeto', async () => {
    await sincronizarLinhasDoProjeto(1, [])
    expect(estado.removidos.sort()).toEqual([10, 11])
    expect(estado.inseridos).toEqual([])
  })

  it('lança o erro do banco, em vez de parecer que gravou', async () => {
    estado.falharEm = 'insert'
    await expect(sincronizarLinhasDoProjeto(1, [10, 11, 99])).rejects.toThrow('falha ao inserir')
    estado.falharEm = 'select'
    await expect(sincronizarLinhasDoProjeto(1, [])).rejects.toThrow('falha ao ler')
  })
})

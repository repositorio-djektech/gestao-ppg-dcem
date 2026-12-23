import { describe, it, expect, vi, beforeEach } from 'vitest'

// Dados 100% fictícios.
const chamadas = vi.hoisted(() => ({
  lista: [] as Array<{ op: string; filtros: any[]; dados?: any }>,
}))

vi.mock('@/lib/supabase/client', () => {
  const tabela = () => {
    const nova = (op: string, dados?: any) => {
      const reg = { op, filtros: [] as any[], dados }
      chamadas.lista.push(reg)
      const cadeia: any = {
        eq: (c: string, v: unknown) => (reg.filtros.push(['eq', c, v]), cadeia),
        neq: (c: string, v: unknown) => (reg.filtros.push(['neq', c, v]), cadeia),
        select: () => cadeia,
        single: () => Promise.resolve({ data: { id: 1, ...dados }, error: null }),
        then: (ok: any) => Promise.resolve({ error: null }).then(ok),
      }
      return cadeia
    }
    return { delete: () => nova('delete'), insert: (d: any) => nova('insert', d) }
  }
  return { supabase: { from: tabela } }
})

import { coautoresProgramaService } from './coautores-programa'

beforeEach(() => {
  chamadas.lista = []
})

const deletes = () => chamadas.lista.filter((c) => c.op === 'delete')

describe('coautoresProgramaService — pesquisador (D-55)', () => {
  it('registrar pesquisador não apaga "sem coautoria" nem outros vínculos', async () => {
    await coautoresProgramaService.confirmarCoautor({
      publicacaoId: 1,
      pesquisadorId: 7,
      tipo: 'pesquisador',
      nomeCitado: 'Pesquisadora Ficticia',
    })
    expect(deletes()).toHaveLength(0)
    const ins = chamadas.lista.find((c) => c.op === 'insert')!
    expect(ins.dados).toMatchObject({
      publicacao_id: 1,
      pesquisador_id: 7,
      discente_id: null,
      egresso_id: null,
      tipo: 'pesquisador',
    })
  })

  it('marcar sem coautoria preserva o vínculo do pesquisador', async () => {
    await coautoresProgramaService.marcarSemCoautoria(1)
    expect(deletes()[0].filtros).toContainEqual(['neq', 'tipo', 'pesquisador'])
  })

  it('confirmar tipo sem_coautoria também preserva o pesquisador', async () => {
    await coautoresProgramaService.confirmarCoautor({
      publicacaoId: 1,
      tipo: 'sem_coautoria',
      nomeCitado: 'x',
    })
    expect(deletes()[0].filtros).toContainEqual(['neq', 'tipo', 'pesquisador'])
  })

  it('adicionar orientando remove só o "sem coautoria" anterior', async () => {
    await coautoresProgramaService.confirmarCoautor({
      publicacaoId: 1,
      discenteId: 3,
      tipo: 'orientando',
      nomeCitado: 'Aluno Ficticio',
    })
    expect(deletes()).toHaveLength(1)
    expect(deletes()[0].filtros).toContainEqual(['eq', 'tipo', 'sem_coautoria'])
  })
})

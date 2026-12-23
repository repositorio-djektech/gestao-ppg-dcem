import { describe, it, expect } from 'vitest'
import { separarCoautores } from './coautoria-programa'

// Dados 100% fictícios.
describe('separarCoautores (D-55)', () => {
  it('pesquisador fica de fora da coautoria válida do programa', () => {
    const r = separarCoautores([
      { tipo: 'orientando' },
      { tipo: 'egresso' },
      { tipo: 'pesquisador' },
    ])
    expect(r.doPrograma.map((c) => c.tipo)).toEqual(['orientando', 'egresso'])
    expect(r.pesquisadores).toHaveLength(1)
    expect(r.semCoautoria).toBe(false)
  })

  it('só pesquisador: nenhuma coautoria do programa (segue pendente)', () => {
    const r = separarCoautores([{ tipo: 'pesquisador' }])
    expect(r.doPrograma).toHaveLength(0)
    expect(r.semCoautoria).toBe(false)
  })

  it('sem coautoria é detectada e convive com pesquisador', () => {
    const r = separarCoautores([{ tipo: 'sem_coautoria' }, { tipo: 'pesquisador' }])
    expect(r.semCoautoria).toBe(true)
    expect(r.pesquisadores).toHaveLength(1)
    expect(r.doPrograma).toHaveLength(0)
  })
})

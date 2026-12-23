import { describe, it, expect } from 'vitest'
import {
  aplicarSupervisorSelecionado,
  opcoesDeSupervisor,
  pesquisadoresVisiveisAoDocente,
} from './supervisor'

// Dados 100% fictícios.
const docentes = [
  { id: 1, nome: 'Docente Um' },
  { id: 2, nome: 'Docente Dois' },
]

describe('opcoesDeSupervisor (D-55)', () => {
  it('coordenação escolhe qualquer docente', () => {
    expect(opcoesDeSupervisor('coordenador', null, docentes)).toEqual([
      { value: '1', label: 'Docente Um' },
      { value: '2', label: 'Docente Dois' },
    ])
  })

  it('docente só se escolhe, marcado como "Você"', () => {
    expect(opcoesDeSupervisor('docente', 2, docentes)).toEqual([
      { value: '2', label: 'Docente Dois (Você)' },
    ])
  })
})

describe('aplicarSupervisorSelecionado', () => {
  it('grava o id e o nome do docente', () => {
    const f = aplicarSupervisorSelecionado({
      role: 'coordenador',
      docenteIdLogado: null,
      valorSelecionado: '1',
      docentes,
      formAtual: { nome: 'Fulano', supervisor: '' } as Record<string, any>,
    })
    expect(f.docente_supervisor_id).toBe('1')
    expect(f.supervisor).toBe('Docente Um')
  })

  it('docente não consegue escolher outro: vale o próprio', () => {
    const f = aplicarSupervisorSelecionado({
      role: 'docente',
      docenteIdLogado: 2,
      valorSelecionado: '1',
      docentes,
      formAtual: { nome: 'Fulano', supervisor: '' } as Record<string, any>,
    })
    expect(f.docente_supervisor_id).toBe('2')
    expect(f.supervisor).toBe('Docente Dois')
  })

  it('limpar a seleção mantém o texto digitado antes', () => {
    const f = aplicarSupervisorSelecionado({
      role: 'coordenador',
      docenteIdLogado: null,
      valorSelecionado: '',
      docentes,
      formAtual: { supervisor: 'Texto antigo' } as Record<string, any>,
    })
    expect(f.docente_supervisor_id).toBe('')
    expect(f.supervisor).toBe('Texto antigo')
  })
})

describe('pesquisadoresVisiveisAoDocente (D-25)', () => {
  const lista = [
    { id: 1, docente_supervisor_id: 1 },
    { id: 2, docente_supervisor_id: 2 },
    { id: 3, docente_supervisor_id: null },
  ]

  it('vê os próprios e os sem supervisor', () => {
    expect(pesquisadoresVisiveisAoDocente(lista, 1).map((p) => p.id)).toEqual([1, 3])
  })

  it('sem cadastro vinculado, não vê nada', () => {
    expect(pesquisadoresVisiveisAoDocente(lista, null)).toEqual([])
  })
})

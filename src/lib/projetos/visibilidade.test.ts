import { describe, it, expect } from 'vitest'
import { projetosParaVinculo, projetosVisiveisAoDocente } from './visibilidade'

// Dados fictícios
const projetos = [
  { id: 1, titulo: 'Coordeno', coordenador_id: 10 },
  { id: 2, titulo: 'Participo', coordenador_id: 20 },
  { id: 3, titulo: 'Alheio', coordenador_id: 20 },
  { id: 4, titulo: 'Sem coordenador', coordenador_id: null },
]
const participacoes = [
  { projeto_id: 2, docente_id: 10 },
  { projeto_id: 3, docente_id: 30 },
]

describe('Projetos visíveis ao docente (D-27)', () => {
  it('vê os que coordena e os em que participa; não vê os demais', () => {
    expect(projetosVisiveisAoDocente(projetos, 10, participacoes).map((p) => p.id)).toEqual([1, 2])
  })

  it('só participações do próprio docente contam', () => {
    expect(projetosVisiveisAoDocente(projetos, 30, participacoes).map((p) => p.id)).toEqual([3])
  })

  it('docente sem cadastro vinculado não vê nenhum', () => {
    expect(projetosVisiveisAoDocente(projetos, null, participacoes)).toEqual([])
    expect(projetosVisiveisAoDocente(projetos, undefined, participacoes)).toEqual([])
  })

  it('não altera a lista original', () => {
    const copia = [...projetos]
    projetosVisiveisAoDocente(projetos, 10, participacoes)
    expect(projetos).toEqual(copia)
  })
})

describe('Projetos do campo "Projeto de pesquisa vinculado" (H-34)', () => {
  const todos = [
    { id: 1, titulo: 'Beta', coordenador_id: 10 },
    { id: 2, titulo: 'Alfa', coordenador_id: 20 },
    { id: 3, titulo: 'Gama', coordenador_id: 20 },
    { id: 4, titulo: 'Delta', coordenador_id: 30 },
  ]
  const parts = [
    { projeto_id: 2, docente_id: 10 },
    { projeto_id: 4, docente_id: 40 },
  ]
  const ids = (l: Array<{ id: number }>) => l.map((p) => p.id)

  it('docente vê só os projetos dele (coordena ou participa), em ordem alfabética', () => {
    const r = projetosParaVinculo(todos, {
      docentesIds: [10],
      participacoes: parts,
      restringir: true,
    })
    expect(ids(r)).toEqual([2, 1])
  })

  it('une os projetos dos docentes autores da publicação', () => {
    const r = projetosParaVinculo(todos, {
      docentesIds: [10, 40],
      participacoes: parts,
      restringir: true,
    })
    expect(ids(r)).toEqual([2, 1, 4])
  })

  it('mantém o projeto já gravado no registro, mesmo que o docente não participe dele', () => {
    const r = projetosParaVinculo(todos, {
      docentesIds: [10],
      participacoes: parts,
      projetoAtualId: 3,
      restringir: true,
    })
    expect(ids(r)).toEqual([2, 1, 3])
  })

  it('docente sem cadastro vinculado só vê o projeto atual', () => {
    expect(
      ids(
        projetosParaVinculo(todos, { docentesIds: [null], participacoes: parts, restringir: true }),
      ),
    ).toEqual([])
    expect(
      ids(
        projetosParaVinculo(todos, {
          docentesIds: [undefined],
          participacoes: parts,
          projetoAtualId: 4,
          restringir: true,
        }),
      ),
    ).toEqual([4])
  })

  it('coordenação vê todos, com os dos autores primeiro', () => {
    const r = projetosParaVinculo(todos, {
      docentesIds: [40],
      participacoes: parts,
      restringir: false,
    })
    expect(ids(r)).toEqual([4, 2, 1, 3])
  })

  it('coordenação sem autores marcados vê todos em ordem alfabética', () => {
    const r = projetosParaVinculo(todos, {
      docentesIds: [],
      participacoes: parts,
      restringir: false,
    })
    expect(ids(r)).toEqual([2, 1, 4, 3]) // Alfa, Beta, Delta, Gama
  })

  it('não altera a lista original', () => {
    const copia = [...todos]
    projetosParaVinculo(todos, { docentesIds: [10], participacoes: parts, restringir: true })
    expect(todos).toEqual(copia)
  })
})

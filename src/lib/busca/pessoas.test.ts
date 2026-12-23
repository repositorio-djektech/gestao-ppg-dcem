import { describe, it, expect } from 'vitest'
import { buscarPessoas, rotaDaPessoa, type PessoaBusca } from './pessoas'

const pessoas: PessoaBusca[] = [
  { id: 1, nome: 'José da Silva', tipo: 'docente' },
  { id: 2, nome: 'Ana Maria Souza', tipo: 'docente' },
  { id: 3, nome: 'Maria José Lima', tipo: 'discente' },
  { id: 4, nome: 'Carlos Jose', tipo: 'discente' },
]

describe('buscarPessoas', () => {
  it('ignora acento e caixa', () => {
    expect(buscarPessoas(pessoas, 'JOSE').map((p) => p.id)).toEqual([1, 4, 3])
  })
  it('exige todas as palavras, em qualquer ordem', () => {
    expect(buscarPessoas(pessoas, 'lima maria').map((p) => p.id)).toEqual([3])
  })
  it('não busca com menos de 2 letras', () => {
    expect(buscarPessoas(pessoas, 'a')).toEqual([])
    expect(buscarPessoas(pessoas, '  ')).toEqual([])
  })
  it('limita por tipo', () => {
    const muitos = Array.from({ length: 10 }, (_, i) => ({
      id: i,
      nome: `Pedro ${i}`,
      tipo: 'discente' as const,
    }))
    expect(buscarPessoas(muitos, 'pedro', 3)).toHaveLength(3)
  })
})

describe('rotaDaPessoa', () => {
  it('leva ao cadastro certo, filtrado pelo nome', () => {
    expect(rotaDaPessoa(pessoas[0])).toBe('/docentes?busca=Jos%C3%A9%20da%20Silva')
    expect(rotaDaPessoa(pessoas[2])).toBe('/discentes?busca=Maria%20Jos%C3%A9%20Lima')
  })
  it('pesquisador leva a Pesquisadores (D-55)', () => {
    expect(rotaDaPessoa({ id: 9, nome: 'Rita Prado', tipo: 'pesquisador' })).toBe(
      '/pesquisadores?busca=Rita%20Prado',
    )
  })
})

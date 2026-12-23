import { describe, it, expect } from 'vitest'
import { diferencaDeLinhas, linhasDoProjeto, nomesDasLinhas } from './linhas'

describe('projeto em várias linhas (H-39)', () => {
  it('lista as linhas do projeto sem repetir e sem pegar as de outro projeto', () => {
    const vinculos = [
      { projeto_id: 1, linha_id: 10 },
      { projeto_id: 1, linha_id: 11 },
      { projeto_id: 1, linha_id: 10 },
      { projeto_id: 2, linha_id: 12 },
    ]
    expect(linhasDoProjeto(vinculos, 1)).toEqual([10, 11])
    expect(linhasDoProjeto(vinculos, '2')).toEqual([12])
    expect(linhasDoProjeto(vinculos, 3)).toEqual([])
  })

  it('calcula o que inserir e o que remover', () => {
    expect(diferencaDeLinhas([1, 2], [2, 3])).toEqual({
      inserir: [3],
      remover: [1],
    })
    expect(diferencaDeLinhas([], [4, 4, 5])).toEqual({
      inserir: [4, 5],
      remover: [],
    })
    expect(diferencaDeLinhas([1, 2], [])).toEqual({
      inserir: [],
      remover: [1, 2],
    })
    expect(diferencaDeLinhas([1, 2], ['2', '1'])).toEqual({
      inserir: [],
      remover: [],
    })
  })

  it('ignora ids inválidos', () => {
    expect(diferencaDeLinhas([0, NaN as any], [null as any, '', 7])).toEqual({
      inserir: [7],
      remover: [],
    })
  })

  it('devolve os nomes em ordem alfabética e ignora linha apagada', () => {
    const nomes = { '1': 'Polímeros', '2': 'Cerâmicas', '3': 'Metais' }
    expect(nomesDasLinhas([1, 2, 99], nomes)).toEqual(['Cerâmicas', 'Polímeros'])
  })
})

import { describe, it, expect } from 'vitest'
import {
  aplicarConclusaoNoFormPesquisador,
  prepararPesquisadorParaGravar,
  rotuloStatusPesquisador,
  statusEfetivoPesquisador,
} from './status'

// Dados 100% fictícios.
const hoje = new Date(2026, 5, 15) // junho de 2026

describe('statusEfetivoPesquisador (D-55)', () => {
  it('sem conclusão: em andamento', () => {
    expect(statusEfetivoPesquisador({ status: 'em_andamento', ano_conclusao: '' }, hoje)).toBe(
      'em_andamento',
    )
  })

  it('conclusão em mês futuro: segue em andamento', () => {
    expect(statusEfetivoPesquisador({ ano_conclusao: '2027-02' }, hoje)).toBe('em_andamento')
  })

  it('conclusão no mês atual ou passado: concluído', () => {
    expect(statusEfetivoPesquisador({ ano_conclusao: '2026-06' }, hoje)).toBe('concluido')
    expect(statusEfetivoPesquisador({ ano_conclusao: '2024-02' }, hoje)).toBe('concluido')
  })

  it('desligado é manual e prevalece sobre a conclusão', () => {
    expect(statusEfetivoPesquisador({ status: 'Desligado', ano_conclusao: '2024-02' }, hoje)).toBe(
      'desligado',
    )
  })

  it('rótulos', () => {
    expect(rotuloStatusPesquisador('concluido')).toBe('Concluído')
    expect(rotuloStatusPesquisador('em_andamento')).toBe('Em andamento')
    expect(rotuloStatusPesquisador('desligado')).toBe('Desligado')
  })
})

describe('formulário do pesquisador', () => {
  it('mudar a conclusão atualiza o status', () => {
    const f = aplicarConclusaoNoFormPesquisador(
      { nome: 'Fulano', status: 'em_andamento' } as Record<string, any>,
      '2025-03',
      hoje,
    )
    expect(f.status).toBe('concluido')
    expect(f.ano_conclusao).toBe('2025-03')
  })

  it('apagar a conclusão volta a em andamento, mas não tira o Desligado', () => {
    expect(aplicarConclusaoNoFormPesquisador({ status: 'concluido' }, '', hoje).status).toBe(
      'em_andamento',
    )
    expect(aplicarConclusaoNoFormPesquisador({ status: 'desligado' }, '', hoje).status).toBe(
      'desligado',
    )
  })

  it('prepararPesquisadorParaGravar grava o status efetivo e a conclusão em AAAA-MM', () => {
    const r = prepararPesquisadorParaGravar(
      { nome: 'Fulano', status: 'em_andamento', ano_conclusao: '2024-02' },
      hoje,
    )
    expect(r.status).toBe('concluido')
    expect(r.ano_conclusao).toBe('2024-02')
  })
})

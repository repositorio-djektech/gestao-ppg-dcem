import { describe, it, expect } from 'vitest'
import {
  deveAvisarFechamento,
  diasParaFechar,
  docentesFechados,
  msAteFechar,
  rotuloFechamento,
  statusDeResposta,
} from './fechamento'

// 31/12/2026 23:59:59 em Brasília (UTC-3)
const FECHA = new Date('2026-12-31T23:59:59-03:00')

describe('fechamento do login dos docentes (D-47)', () => {
  it('fecha no segundo exato: 23:59:58 aberto, 23:59:59 fechado', () => {
    expect(docentesFechados(FECHA, new Date('2026-12-31T23:59:58-03:00'))).toBe(false)
    expect(docentesFechados(FECHA, new Date('2026-12-31T23:59:59-03:00'))).toBe(true)
    expect(docentesFechados(FECHA, new Date('2027-01-01T00:00:00-03:00'))).toBe(true)
  })

  it('sem prazo informado nunca fecha', () => {
    expect(docentesFechados(null, new Date())).toBe(false)
    expect(msAteFechar(null, new Date())).toBeNull()
    expect(diasParaFechar(null, new Date())).toBeNull()
    expect(deveAvisarFechamento(null, new Date())).toBe(false)
  })

  it('conta os dias até o fechamento (arredondando para cima)', () => {
    expect(diasParaFechar(FECHA, new Date('2026-12-24T23:59:59-03:00'))).toBe(7)
    expect(diasParaFechar(FECHA, new Date('2026-12-24T23:59:58-03:00'))).toBe(8)
    expect(diasParaFechar(FECHA, new Date('2026-12-31T12:00:00-03:00'))).toBe(1)
    expect(diasParaFechar(FECHA, new Date('2027-01-02T00:00:00-03:00'))).toBeNull()
  })

  it('aviso: só nos 7 dias anteriores e enquanto está aberto', () => {
    expect(deveAvisarFechamento(FECHA, new Date('2026-12-09T10:00:00-03:00'))).toBe(false)
    expect(deveAvisarFechamento(FECHA, new Date('2026-12-23T10:00:00-03:00'))).toBe(false)
    expect(deveAvisarFechamento(FECHA, new Date('2026-12-24T23:59:59-03:00'))).toBe(true)
    expect(deveAvisarFechamento(FECHA, new Date('2026-12-31T23:59:58-03:00'))).toBe(true)
    // já fechou: o aviso some (o docente nem está mais logado)
    expect(deveAvisarFechamento(FECHA, new Date('2026-12-31T23:59:59-03:00'))).toBe(false)
  })

  it('rótulo no horário de Brasília, mesmo vindo em UTC', () => {
    expect(rotuloFechamento(new Date('2027-01-01T02:59:59Z'))).toBe('31/12/2026 às 23:59:59')
    expect(rotuloFechamento(null)).toBeNull()
  })

  it('statusDeResposta: lê a resposta do banco', () => {
    const s = statusDeResposta({
      liberado: false,
      libera_ate: '2027-01-01T02:59:59+00:00',
      agora: '2027-01-05T12:00:00+00:00',
    })
    expect(s.liberado).toBe(false)
    expect(s.liberaAte?.toISOString()).toBe('2027-01-01T02:59:59.000Z')
    expect(s.agora.toISOString()).toBe('2027-01-05T12:00:00.000Z')
  })

  it('statusDeResposta: resposta ausente ou estranha libera (erro nunca fecha o sistema)', () => {
    const local = new Date('2026-12-10T00:00:00Z')
    for (const ruim of [null, undefined, 'x', 7, {}, { liberado: 'nao' }]) {
      const s = statusDeResposta(ruim, local)
      expect(s.liberado).toBe(true)
      expect(s.liberaAte).toBeNull()
      expect(s.agora).toBe(local)
    }
  })
})

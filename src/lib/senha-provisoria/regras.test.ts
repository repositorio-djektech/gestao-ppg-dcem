import { describe, it, expect } from 'vitest'
import {
  SENHA_MIN,
  podeGerarSenhaProvisoria,
  podeReceberSenhaProvisoria,
  trocaDeSenhaObrigatoria,
  validarNovaSenha,
} from './regras'

describe('senha provisória (D-48)', () => {
  it('só suporte e coordenador geram', () => {
    expect(podeGerarSenhaProvisoria('suporte')).toBe(true)
    expect(podeGerarSenhaProvisoria('coordenador')).toBe(true)
    for (const r of ['auxiliar', 'docente', 'capes', null, undefined] as const) {
      expect(podeGerarSenhaProvisoria(r)).toBe(false)
    }
  })

  it('docente, auxiliar e coordenador recebem, e nunca a própria conta (D-60)', () => {
    expect(podeReceberSenhaProvisoria({ role: 'docente' }, false)).toBe(true)
    expect(podeReceberSenhaProvisoria({ role: 'auxiliar' }, false)).toBe(true)
    expect(podeReceberSenhaProvisoria({ role: 'coordenador' }, false)).toBe(true)
    expect(podeReceberSenhaProvisoria({ role: 'docente' }, true)).toBe(false)
    expect(podeReceberSenhaProvisoria({ role: 'coordenador' }, true)).toBe(false)
    for (const role of ['suporte', 'capes']) {
      expect(podeReceberSenhaProvisoria({ role }, false)).toBe(false)
    }
  })

  it('troca obrigatória: marca preenchida em docente/auxiliar/coordenador, nunca em suporte', () => {
    const marca = '2026-12-18T10:00:00Z'
    expect(trocaDeSenhaObrigatoria({ role: 'docente', senha_provisoria_em: marca })).toBe(true)
    expect(trocaDeSenhaObrigatoria({ role: 'auxiliar', senha_provisoria_em: marca })).toBe(true)
    expect(
      trocaDeSenhaObrigatoria({
        role: 'coordenador',
        senha_provisoria_em: marca,
      }),
    ).toBe(true)
    expect(trocaDeSenhaObrigatoria({ role: 'suporte', senha_provisoria_em: marca })).toBe(false)
    expect(trocaDeSenhaObrigatoria({ role: 'docente', senha_provisoria_em: null })).toBe(false)
    expect(trocaDeSenhaObrigatoria(null)).toBe(false)
  })

  it('valida a senha nova', () => {
    expect(validarNovaSenha('', 'abcdefgh', 'abcdefgh')).toMatch(/senha atual/)
    expect(validarNovaSenha('x', 'curta', 'curta')).toContain(String(SENHA_MIN))
    expect(validarNovaSenha('x', 'abcdefgh', 'abcdefgX')).toMatch(/não coincidem/)
    expect(validarNovaSenha('abcdefgh', 'abcdefgh', 'abcdefgh')).toMatch(/diferente/)
    expect(validarNovaSenha('provisoria', 'abcdefgh', 'abcdefgh')).toBeNull()
  })
})

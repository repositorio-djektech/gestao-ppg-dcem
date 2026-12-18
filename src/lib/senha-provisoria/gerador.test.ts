import { describe, it, expect } from 'vitest'
import {
  gerarSenhaProvisoria,
  TAMANHO_SENHA_PROVISORIA,
} from '../../../supabase/functions/definir-senha-provisoria/senha'

describe('gerarSenhaProvisoria (Edge Function)', () => {
  it('gera 12 caracteres em grupos de 4, com maiúscula, minúscula e número', () => {
    for (let i = 0; i < 200; i++) {
      const s = gerarSenhaProvisoria()
      expect(s).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/)
      expect(s.replace(/-/g, '')).toHaveLength(TAMANHO_SENHA_PROVISORIA)
      expect(s).toMatch(/[A-Z]/)
      expect(s).toMatch(/[a-z]/)
      expect(s).toMatch(/[0-9]/)
    }
  })

  it('não usa caracteres que se confundem (I, O, l, o, 0, 1)', () => {
    for (let i = 0; i < 200; i++) {
      expect(gerarSenhaProvisoria()).not.toMatch(/[IOlo01]/)
    }
  })

  it('não repete senha entre chamadas', () => {
    const vistas = new Set(Array.from({ length: 500 }, () => gerarSenhaProvisoria()))
    expect(vistas.size).toBe(500)
  })
})

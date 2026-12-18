import { describe, it, expect } from 'vitest'
import { exibirCpfDiscente } from './utils'

describe('exibirCpfDiscente (D-49)', () => {
  it('mostra o CPF formatado para quem o lê', () => {
    expect(exibirCpfDiscente({ cpf: '11111111111', cpf_informado: true })).toBe('111.111.111-11')
  })
  it('mostra "Restrito" quando há CPF mas o perfil não o lê', () => {
    expect(exibirCpfDiscente({ cpf: '', cpf_informado: true })).toBe('Restrito')
  })
  it('mostra traço quando não há CPF', () => {
    expect(exibirCpfDiscente({ cpf: '', cpf_informado: false })).toBe('—')
    expect(exibirCpfDiscente({})).toBe('—')
  })
})

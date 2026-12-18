import { describe, it, expect } from 'vitest'
import { linkEnviarSenhaPorEmail } from './email-senha'

describe('linkEnviarSenhaPorEmail', () => {
  it('monta o mailto com destinatário, assunto e a senha no corpo', () => {
    const link = linkEnviarSenhaPorEmail({
      email: 'maria@ufs.br',
      nome: 'Maria',
      senha: 'Xk7p-Rm3w-Qa9d',
    })
    expect(link.startsWith('mailto:maria@ufs.br?')).toBe(true)
    const params = new URLSearchParams(link.split('?')[1])
    expect(params.get('subject')).toContain('Senha provisória')
    expect(params.get('body')).toContain('Xk7p-Rm3w-Qa9d')
    expect(params.get('body')).toContain('Olá, Maria.')
  })
})

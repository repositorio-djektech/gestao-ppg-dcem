import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const estado = vi.hoisted(() => ({
  liberado: true,
  mensagem: null as string | null,
  limparMensagem: vi.fn(),
}))
vi.mock('@/hooks/use-login-docentes', () => ({ useLoginDocentes: () => estado }))
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ signIn: vi.fn(), reloadProfile: vi.fn() }),
}))
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: {} } }))
vi.mock('@/services/usuarios', () => ({ usuariosService: {} }))
vi.mock('@/components/pwa/PwaInstallPrompt', () => ({ PwaInstallPrompt: () => null }))

import Login from './Login'
import { MENSAGEM_FECHAMENTO_DOCENTES } from '@/lib/login-docentes/fechamento'

function montar() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>,
  )
}

describe('Login com o acesso dos docentes fechado (D-47)', () => {
  beforeEach(() => {
    estado.liberado = true
    estado.mensagem = null
  })

  it('liberado: sem aviso e com o link de cadastro', () => {
    montar()
    expect(screen.queryByTestId('aviso-login-docentes-fechado')).toBeNull()
    expect(screen.getByText('Não tem conta? Cadastre-se.')).not.toBeNull()
  })

  it('fechado: mostra o aviso, mantém o formulário de login e esconde o cadastro', () => {
    estado.liberado = false
    montar()
    const aviso = screen.getByTestId('aviso-login-docentes-fechado')
    expect(aviso.textContent).toContain(MENSAGEM_FECHAMENTO_DOCENTES)
    expect(aviso.textContent).toContain('Coordenação e suporte continuam entrando')
    expect(screen.getByRole('button', { name: 'Entrar' })).not.toBeNull()
    expect(screen.queryByText('Não tem conta? Cadastre-se.')).toBeNull()
  })

  it('docente derrubado da sessão volta ao login vendo o motivo', () => {
    estado.mensagem = MENSAGEM_FECHAMENTO_DOCENTES
    montar()
    expect(screen.getByTestId('aviso-login-docentes-fechado')).not.toBeNull()
  })
})

describe('Login: "Esqueceu a senha?" (D-48)', () => {
  it('é um link para a tela de pedido, não mais a recuperação por e-mail', () => {
    estado.liberado = true
    estado.mensagem = null
    montar()
    const link = screen.getByRole('link', { name: 'Esqueceu a senha?' }) as HTMLAnchorElement
    expect(link.getAttribute('href')).toBe('/esqueci-senha')
    expect(screen.queryByText('Recuperar Senha')).toBeNull()
  })
})

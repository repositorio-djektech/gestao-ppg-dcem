import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  user: { email: 'maria@ufs.br' },
  profile: {
    role: 'docente',
    senha_provisoria_em: '2026-12-18T10:00:00Z',
  } as any,
  reloadProfile: vi.fn(async () => null),
}))
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => auth }))
const trocar = vi.hoisted(() => vi.fn())
vi.mock('@/services/senhas', () => ({ trocarSenha: trocar }))
const navegar = vi.hoisted(() => vi.fn())
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig<typeof import('react-router-dom')>()),
  useNavigate: () => navegar,
}))
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }))

import TrocarSenha from './TrocarSenha'

function preencher(atual: string, nova: string, conf: string) {
  fireEvent.change(screen.getByLabelText('Senha atual'), {
    target: { value: atual },
  })
  fireEvent.change(screen.getByLabelText('Nova senha'), {
    target: { value: nova },
  })
  fireEvent.change(screen.getByLabelText('Repita a nova senha'), {
    target: { value: conf },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
}
const montar = () =>
  render(
    <MemoryRouter>
      <TrocarSenha />
    </MemoryRouter>,
  )

describe('TrocarSenha (D-48)', () => {
  beforeEach(() => {
    trocar.mockReset()
    navegar.mockReset()
    auth.reloadProfile.mockClear()
    auth.profile = {
      role: 'docente',
      senha_provisoria_em: '2026-12-18T10:00:00Z',
    }
  })

  it('obrigatória: avisa que nenhuma outra tela abre e orienta usar a senha provisória', () => {
    montar()
    expect(screen.getByRole('status').textContent).toMatch(/Nenhuma outra tela abre/)
    expect(screen.getByText(/senha provisória que a coordenação informou/)).not.toBeNull()
  })

  it('trocando a provisória: troca, recarrega o perfil e vai para o início', async () => {
    trocar.mockResolvedValue(undefined)
    montar()
    preencher('Xk7p-Rm3w-Qa9d', 'minha-senha-nova', 'minha-senha-nova')
    await waitFor(() =>
      expect(trocar).toHaveBeenCalledWith('maria@ufs.br', 'Xk7p-Rm3w-Qa9d', 'minha-senha-nova'),
    )
    await waitFor(() => expect(navegar).toHaveBeenCalledWith('/', { replace: true }))
    expect(auth.reloadProfile).toHaveBeenCalled()
  })

  it('senhas diferentes: não chama o serviço', () => {
    montar()
    preencher('Xk7p-Rm3w-Qa9d', 'minha-senha-nova', 'outra-coisa-aqui')
    expect(trocar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/não coincidem/)
  })

  it('senha curta: não chama o serviço', () => {
    montar()
    preencher('Xk7p-Rm3w-Qa9d', 'curta', 'curta')
    expect(trocar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/no mínimo 8/)
  })

  it('erro do serviço aparece e não navega', async () => {
    trocar.mockImplementation(async () => {
      throw new Error('Confira a senha atual')
    })
    montar()
    preencher('errada-errada', 'minha-senha-nova', 'minha-senha-nova')
    expect((await screen.findByRole('alert')).textContent).toMatch(/Confira a senha atual/)
    expect(navegar).not.toHaveBeenCalled()
  })

  it('troca voluntária (sem marca): sem aviso de obrigatoriedade e sem redirecionar', async () => {
    auth.profile = { role: 'docente', senha_provisoria_em: null }
    trocar.mockResolvedValue(undefined)
    montar()
    expect(screen.queryByText(/Nenhuma outra tela abre/)).toBeNull()
    preencher('senha-antiga-1', 'minha-senha-nova', 'minha-senha-nova')
    await waitFor(() => expect(trocar).toHaveBeenCalled())
    expect(navegar).not.toHaveBeenCalled()
  })
})

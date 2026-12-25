import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const auth = vi.hoisted(() => ({
  session: { user: { id: 'u1' } } as any,
  loading: false,
  role: 'docente',
  profile: null as any,
  profileLoading: false,
}))
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => auth }))
vi.mock('@/hooks/use-login-docentes', () => ({
  useLoginDocentes: () => ({ avisoFechamento: false, rotuloFechamento: null }),
}))
vi.mock('./AppSidebar', () => ({ AppSidebar: () => null }))
vi.mock('./AppHeader', () => ({ AppHeader: () => null }))
vi.mock('@/components/pwa/PwaInstallPrompt', () => ({
  PwaInstallPrompt: () => null,
}))

import Layout from './Layout'

function montar(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<p>Início</p>} />
          <Route path="/docentes" element={<p>Docentes</p>} />
          <Route path="/trocar-senha" element={<p>Trocar senha</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('Layout com senha provisória pendente (D-48)', () => {
  beforeEach(() => {
    auth.profileLoading = false
    auth.role = 'docente'
    auth.profile = {
      role: 'docente',
      senha_provisoria_em: '2026-12-18T10:00:00Z',
    }
  })

  it('qualquer tela leva à troca de senha', () => {
    montar('/docentes')
    expect(screen.getByText('Trocar senha')).not.toBeNull()
    expect(screen.queryByText('Docentes')).toBeNull()
  })

  it('a própria tela de troca abre', () => {
    montar('/trocar-senha')
    expect(screen.getByText('Trocar senha')).not.toBeNull()
  })

  it('depois da troca (marca limpa) o sistema abre normalmente', () => {
    auth.profile = { role: 'docente', senha_provisoria_em: null }
    montar('/docentes')
    expect(screen.getByText('Docentes')).not.toBeNull()
  })

  it('coordenador com senha provisória também é obrigado a trocar (D-60)', () => {
    auth.role = 'coordenador'
    auth.profile = {
      role: 'coordenador',
      senha_provisoria_em: '2026-12-18T10:00:00Z',
    }
    montar('/docentes')
    expect(screen.getByText('Trocar senha')).not.toBeNull()
  })

  it('suporte nunca fica preso, mesmo com a marca preenchida', () => {
    auth.role = 'suporte'
    auth.profile = {
      role: 'suporte',
      senha_provisoria_em: '2026-12-18T10:00:00Z',
    }
    montar('/docentes')
    expect(screen.getByText('Docentes')).not.toBeNull()
  })

  it('enquanto o perfil não chega, nenhuma tela abre (evita abrir antes de redirecionar)', () => {
    auth.profile = null
    auth.profileLoading = true
    montar('/docentes')
    expect(screen.queryByText('Docentes')).toBeNull()
    expect(screen.queryByText('Trocar senha')).toBeNull()
  })
})

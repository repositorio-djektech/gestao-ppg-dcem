import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const estado = vi.hoisted(() => ({
  liberado: false,
  rotuloFechamento: '31/12/2026 às 23:59:59' as string | null,
  liberando: false,
  liberar: vi.fn(),
}))
vi.mock('@/hooks/use-login-docentes', () => ({ useLoginDocentes: () => estado }))
vi.mock('@/hooks/use-periodo', () => ({
  usePeriodo: () => ({
    periodo: { nome: 'Quadriênio 2025–2028', ano_inicio: 2025, ano_fim: 2028 },
  }),
}))
vi.mock('@/lib/periodos/periodo', () => ({ rotuloPeriodo: () => '2025–2028' }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ toast }))

import { LoginDocentesSwitch } from './LoginDocentesSwitch'

describe('LoginDocentesSwitch (D-47)', () => {
  beforeEach(() => {
    estado.liberado = false
    estado.liberando = false
    estado.liberar.mockReset()
    toast.mockReset()
  })

  it('fechado: a chave está desligada e clicar abre o modal de confirmação sem liberar ainda', () => {
    render(<LoginDocentesSwitch />)
    const chave = screen.getByRole('switch')
    expect((chave as HTMLButtonElement).disabled).toBe(false)
    expect(chave.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(chave)
    expect(screen.getByText('Liberar o login dos docentes?')).not.toBeNull()
    expect(estado.liberar).not.toHaveBeenCalled()
  })

  it('cancelar no modal não libera', () => {
    render(<LoginDocentesSwitch />)
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(estado.liberar).not.toHaveBeenCalled()
  })

  it('confirmar libera e avisa com toast', async () => {
    estado.liberar.mockResolvedValue({ ok: true, status: {} })
    render(<LoginDocentesSwitch />)
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: 'Liberar login' }))
    await waitFor(() => expect(estado.liberar).toHaveBeenCalledTimes(1))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Login dos docentes liberado' }),
      ),
    )
  })

  it('falha ao liberar mostra o motivo e não esconde o erro', async () => {
    estado.liberar.mockResolvedValue({ ok: false, motivo: 'erro', mensagem: 'falha de rede' })
    render(<LoginDocentesSwitch />)
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: 'Liberar login' }))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Não foi possível liberar',
          description: 'falha de rede',
          variant: 'destructive',
        }),
      ),
    )
  })

  it('liberado: a chave fica ligada e travada (só libera, não bloqueia) e informa o fechamento', () => {
    estado.liberado = true
    render(<LoginDocentesSwitch />)
    const chave = screen.getByRole('switch')
    expect((chave as HTMLButtonElement).disabled).toBe(true)
    expect(chave.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('login-docentes-switch').getAttribute('title')).toContain(
      '31/12/2026 às 23:59:59',
    )
    fireEvent.click(chave)
    expect(screen.queryByText('Liberar o login dos docentes?')).toBeNull()
  })
})

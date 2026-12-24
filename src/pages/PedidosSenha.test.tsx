import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

const svc = vi.hoisted(() => ({
  listarPedidosSenha: vi.fn(),
  gerarSenhaProvisoria: vi.fn(),
  dispensarPedidoSenha: vi.fn(),
  avisarPedidosSenhaMudaram: vi.fn(),
}))
vi.mock('@/services/senhas', () => svc)
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ toast }))

import PedidosSenha from './PedidosSenha'

const aberto = {
  id: 'p1',
  user_id: 'u1',
  status: 'aberto',
  created_at: '2026-12-18T13:00:00Z',
  encerrado_em: null,
  profile: {
    user_id: 'u1',
    name: 'Maria Souza',
    email: 'maria@ufs.br',
    role: 'docente',
    docente_id: 1,
  },
}
const encerrado = {
  ...aberto,
  id: 'p0',
  status: 'atendido',
  encerrado_em: '2026-12-17T10:00:00Z',
}

describe('PedidosSenha (D-48)', () => {
  beforeEach(() => {
    Object.values(svc).forEach((m) => m.mockReset())
    toast.mockReset()
    svc.listarPedidosSenha.mockResolvedValue([aberto, encerrado])
  })

  it('lista os abertos e os encerrados recentes', async () => {
    render(<PedidosSenha />)
    const cartoes = await screen.findAllByTestId('pedido-aberto')
    expect(cartoes).toHaveLength(1)
    expect(within(cartoes[0]).getByText('Maria Souza')).not.toBeNull()
    expect(screen.getByText('Atendido')).not.toBeNull()
  })

  it('sem pedidos abertos, avisa', async () => {
    svc.listarPedidosSenha.mockResolvedValue([])
    render(<PedidosSenha />)
    expect(await screen.findByText('Nenhum pedido aberto.')).not.toBeNull()
  })

  it('gerar mostra a senha uma vez, com Copiar e Enviar por e-mail; a lista só recarrega ao fechar', async () => {
    svc.gerarSenhaProvisoria.mockResolvedValue('Xk7p-Rm3w-Qa9d')
    render(<PedidosSenha />)
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar senha provisória' }))
    expect((await screen.findByTestId('senha-provisoria')).textContent).toBe('Xk7p-Rm3w-Qa9d')
    expect(svc.gerarSenhaProvisoria).toHaveBeenCalledWith('u1')
    expect(screen.getByRole('button', { name: /Copiar/ })).not.toBeNull()
    const email = screen.getByRole('link', {
      name: /Enviar por e-mail/,
    }) as HTMLAnchorElement
    expect(email.href.startsWith('mailto:maria@ufs.br')).toBe(true)
    expect(svc.listarPedidosSenha).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }))
    await waitFor(() => expect(svc.listarPedidosSenha).toHaveBeenCalledTimes(2))
    expect(svc.avisarPedidosSenhaMudaram).toHaveBeenCalled()
    expect(screen.queryByTestId('senha-provisoria')).toBeNull()
  })

  it('Copiar usa a área de transferência', async () => {
    const escrever = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: escrever },
      configurable: true,
    })
    svc.gerarSenhaProvisoria.mockResolvedValue('Xk7p-Rm3w-Qa9d')
    render(<PedidosSenha />)
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar senha provisória' }))
    fireEvent.click(await screen.findByRole('button', { name: /Copiar/ }))
    await waitFor(() => expect(escrever).toHaveBeenCalledWith('Xk7p-Rm3w-Qa9d'))
  })

  it('falha ao gerar mostra o motivo e não abre o painel', async () => {
    svc.gerarSenhaProvisoria.mockImplementation(async () => {
      throw new Error('Só contas de docente e auxiliar recebem senha provisória')
    })
    render(<PedidosSenha />)
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar senha provisória' }))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Senha não gerada',
          variant: 'destructive',
        }),
      ),
    )
    expect(screen.queryByTestId('senha-provisoria')).toBeNull()
  })

  it('dispensar encerra o pedido e recarrega a lista', async () => {
    svc.dispensarPedidoSenha.mockResolvedValue(undefined)
    render(<PedidosSenha />)
    fireEvent.click(await screen.findByRole('button', { name: 'Dispensar' }))
    await waitFor(() => expect(svc.dispensarPedidoSenha).toHaveBeenCalledWith('p1'))
    await waitFor(() => expect(svc.listarPedidosSenha).toHaveBeenCalledTimes(2))
  })

  it('Atualizar busca de novo, mostra o pedido que chegou e avisa o contador do menu', async () => {
    svc.listarPedidosSenha.mockResolvedValueOnce([])
    render(<PedidosSenha />)
    expect(await screen.findByText('Nenhum pedido aberto.')).not.toBeNull()
    expect(screen.getByText(/Atualizado às/)).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(await screen.findByTestId('pedido-aberto')).not.toBeNull()
    expect(svc.listarPedidosSenha).toHaveBeenCalledTimes(2)
    expect(svc.avisarPedidosSenhaMudaram).toHaveBeenCalledTimes(2)
  })

  it('recarrega sozinha ao voltar para a aba', async () => {
    render(<PedidosSenha />)
    await screen.findByTestId('pedido-aberto')
    fireEvent.focus(window)
    await waitFor(() => expect(svc.listarPedidosSenha).toHaveBeenCalledTimes(2))
  })
})

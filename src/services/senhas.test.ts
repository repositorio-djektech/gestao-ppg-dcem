import { describe, it, expect, vi, beforeEach } from 'vitest'

const mock = vi.hoisted(() => ({
  rpc: vi.fn(),
  invoke: vi.fn(),
  signIn: vi.fn(),
  updateUser: vi.fn(),
  from: vi.fn(),
}))
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    rpc: mock.rpc,
    from: mock.from,
    functions: { invoke: mock.invoke },
    auth: { signInWithPassword: mock.signIn, updateUser: mock.updateUser },
  },
}))
vi.mock('@/services/logs', () => ({ registrarLog: vi.fn(async () => {}) }))

import {
  contarPedidosSenhaAbertos,
  dispensarPedidoSenha,
  gerarSenhaProvisoria,
  listarPedidosSenha,
  solicitarResetSenha,
  trocarSenha,
} from './senhas'

beforeEach(() => {
  Object.values(mock).forEach((m) => m.mockReset())
})

describe('solicitarResetSenha', () => {
  it('chama a função pública com o identificador sem espaços', async () => {
    mock.rpc.mockResolvedValue({ error: null })
    await solicitarResetSenha('  maria@ufs.br ')
    expect(mock.rpc).toHaveBeenCalledWith('solicitar_reset_senha', {
      p_identificador: 'maria@ufs.br',
    })
  })

  it('erro do banco vira mensagem genérica, sem vazar detalhe', async () => {
    mock.rpc.mockResolvedValue({
      error: { message: 'detalhe interno do banco' },
    })
    await expect(solicitarResetSenha('x@y.z')).rejects.toThrow(/Não foi possível enviar o pedido/)
  })
})

describe('listarPedidosSenha', () => {
  it('liga o perfil pelo nome da constraint (a tabela tem duas chaves para profiles)', async () => {
    const limit = vi.fn().mockResolvedValue({ data: [], error: null })
    const select = vi.fn(() => ({ order: () => ({ limit }) }))
    mock.from.mockReturnValue({ select })
    await listarPedidosSenha()
    const colunas = (select.mock.calls as unknown as string[][])[0][0]
    expect(colunas).toContain('profiles!pedidos_reset_senha_user_id_fkey(')
    expect(colunas).not.toContain('profiles!user_id')
  })

  it('traduz o erro do banco em mensagem para a tela', async () => {
    const limit = vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST201' } })
    mock.from.mockReturnValue({ select: () => ({ order: () => ({ limit }) }) })
    await expect(listarPedidosSenha()).rejects.toThrow(/carregar os pedidos/i)
  })
})

describe('contarPedidosSenhaAbertos', () => {
  it('devolve a contagem de pedidos abertos', async () => {
    const eq = vi.fn(async () => ({ count: 3, error: null }))
    mock.from.mockReturnValue({ select: () => ({ eq }) })
    expect(await contarPedidosSenhaAbertos()).toBe(3)
    expect(mock.from).toHaveBeenCalledWith('pedidos_reset_senha')
    expect(eq).toHaveBeenCalledWith('status', 'aberto')
  })

  it('sem permissão ou com erro, conta zero (o menu não quebra)', async () => {
    mock.from.mockReturnValue({
      select: () => ({
        eq: async () => ({ count: null, error: { code: '42501' } }),
      }),
    })
    expect(await contarPedidosSenhaAbertos()).toBe(0)
  })
})

describe('dispensarPedidoSenha', () => {
  it('chama a função e avisa o menu', async () => {
    mock.rpc.mockResolvedValue({ error: null })
    const ouvinte = vi.fn()
    window.addEventListener('ppg:pedidos-senha-mudaram', ouvinte)
    await dispensarPedidoSenha('p1')
    window.removeEventListener('ppg:pedidos-senha-mudaram', ouvinte)
    expect(mock.rpc).toHaveBeenCalledWith('dispensar_pedido_reset_senha', {
      p_id: 'p1',
    })
    expect(ouvinte).toHaveBeenCalledTimes(1)
  })

  it('pedido já encerrado tem mensagem própria', async () => {
    mock.rpc.mockResolvedValue({ error: { code: 'PT404', message: 'x' } })
    await expect(dispensarPedidoSenha('p1')).rejects.toThrow(/já encerrado/)
  })
})

describe('gerarSenhaProvisoria', () => {
  it('devolve a senha da Edge Function', async () => {
    mock.invoke.mockResolvedValue({
      data: { senha: 'Xk7p-Rm3w-Qa9d' },
      error: null,
    })
    expect(await gerarSenhaProvisoria('u1')).toBe('Xk7p-Rm3w-Qa9d')
    expect(mock.invoke).toHaveBeenCalledWith('definir-senha-provisoria', {
      body: { userId: 'u1' },
    })
  })

  it('mostra o motivo que a função devolveu (ex.: conta que não recebe senha provisória)', async () => {
    mock.invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'non-2xx',
        context: {
          json: async () => ({
            erro: 'Só contas de docente e auxiliar recebem senha provisória',
          }),
        },
      },
    })
    await expect(gerarSenhaProvisoria('u1')).rejects.toThrow(/docente e auxiliar/)
  })

  it('sem senha na resposta, falha', async () => {
    mock.invoke.mockResolvedValue({ data: {}, error: null })
    await expect(gerarSenhaProvisoria('u1')).rejects.toThrow()
  })
})

describe('trocarSenha', () => {
  it('reautentica com a senha atual e só então troca', async () => {
    mock.signIn.mockResolvedValue({ error: null })
    mock.updateUser.mockResolvedValue({ error: null })
    await trocarSenha('a@b.c', 'atual', 'nova-senha')
    expect(mock.signIn).toHaveBeenCalledWith({
      email: 'a@b.c',
      password: 'atual',
    })
    expect(mock.updateUser).toHaveBeenCalledWith({ password: 'nova-senha' })
  })

  it('senha atual errada: não troca e não diz qual dado falhou', async () => {
    mock.signIn.mockResolvedValue({
      error: { message: 'Invalid login credentials' },
    })
    await expect(trocarSenha('a@b.c', 'errada', 'nova-senha')).rejects.toThrow(
      /Confira a senha atual/,
    )
    expect(mock.updateUser).not.toHaveBeenCalled()
  })
})

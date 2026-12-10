import { describe, it, expect, vi } from 'vitest'

vi.mock('@/services/logs', () => ({ registrarLog: vi.fn(async () => {}) }))

import { liberarLoginDocentes, obterStatusLoginDocentes } from './login-docentes'
import { registrarLog } from '@/services/logs'

const STATUS_FECHADO = {
  liberado: false,
  libera_ate: '2027-01-01T02:59:59+00:00',
  agora: '2027-01-05T12:00:00+00:00',
}
const STATUS_ABERTO = {
  liberado: true,
  libera_ate: '2028-01-01T02:59:59+00:00',
  agora: '2027-01-05T12:00:00+00:00',
}

/** Cliente mínimo: só `rpc`, devolvendo `{ data, error }` por função. */
function clienteRpc(respostas: Record<string, { data?: unknown; error?: unknown }>) {
  const rpc = vi.fn(async (nome: string) => ({ data: null, error: null, ...respostas[nome] }))
  return { client: { rpc } as any, rpc }
}

describe('obterStatusLoginDocentes', () => {
  it('lê a função login_docentes_status', async () => {
    const { client, rpc } = clienteRpc({ login_docentes_status: { data: STATUS_FECHADO } })
    const s = await obterStatusLoginDocentes(client)
    expect(s.liberado).toBe(false)
    expect(s.liberaAte?.toISOString()).toBe('2027-01-01T02:59:59.000Z')
    expect(rpc).toHaveBeenCalledWith('login_docentes_status')
  })

  it('erro do banco vira exceção (o hook mantém o último estado)', async () => {
    const { client } = clienteRpc({ login_docentes_status: { error: { message: 'falhou' } } })
    await expect(obterStatusLoginDocentes(client)).rejects.toThrow('falhou')
  })
})

describe('liberarLoginDocentes', () => {
  it('só suporte e coordenador: os outros nem chegam ao banco', async () => {
    for (const role of ['docente', 'auxiliar', 'capes', null, undefined] as const) {
      const { client, rpc } = clienteRpc({ liberar_login_docentes: { data: STATUS_ABERTO } })
      const r = await liberarLoginDocentes({ role }, client)
      expect(r).toEqual({ ok: false, motivo: 'sem_permissao' })
      expect(rpc).not.toHaveBeenCalled()
    }
  })

  it('coordenador e suporte liberam e o resultado traz o novo prazo', async () => {
    for (const role of ['coordenador', 'suporte'] as const) {
      const { client, rpc } = clienteRpc({ liberar_login_docentes: { data: STATUS_ABERTO } })
      const r = await liberarLoginDocentes({ role }, client)
      expect(rpc).toHaveBeenCalledWith('liberar_login_docentes')
      expect(r.ok).toBe(true)
      if (r.ok) {
        expect(r.status.liberado).toBe(true)
        expect(r.status.liberaAte?.toISOString()).toBe('2028-01-01T02:59:59.000Z')
      }
    }
    expect(registrarLog).toHaveBeenCalledWith(
      expect.objectContaining({ entidade: 'login_docentes', acao: 'editar' }),
    )
  })

  it('negado pelo banco (42501) vira sem_permissao; outro erro vira mensagem', async () => {
    const negado = clienteRpc({
      liberar_login_docentes: { error: { code: '42501', message: 'x' } },
    })
    expect(await liberarLoginDocentes({ role: 'coordenador' }, negado.client)).toEqual({
      ok: false,
      motivo: 'sem_permissao',
    })
    const quebrou = clienteRpc({ liberar_login_docentes: { error: { message: 'rede caiu' } } })
    expect(await liberarLoginDocentes({ role: 'coordenador' }, quebrou.client)).toEqual({
      ok: false,
      motivo: 'erro',
      mensagem: 'rede caiu',
    })
  })
})

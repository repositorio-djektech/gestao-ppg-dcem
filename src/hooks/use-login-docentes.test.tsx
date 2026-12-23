import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'

const auth = vi.hoisted(() => ({
  role: 'docente' as string | null,
  isAvaliador: false,
  signOut: vi.fn(async () => ({})),
  definirLoginDocentesFechado: vi.fn(),
}))
vi.mock('@/hooks/use-auth', () => ({ useAuth: () => auth }))

const servico = vi.hoisted(() => ({
  obterStatusLoginDocentes: vi.fn(),
  liberarLoginDocentes: vi.fn(),
}))
vi.mock('@/services/login-docentes', () => servico)

import { LoginDocentesProvider, useLoginDocentes } from './use-login-docentes'
import { MENSAGEM_FECHAMENTO_DOCENTES } from '@/lib/login-docentes/fechamento'

const AGORA = new Date('2026-12-31T23:59:00-03:00')
const FECHA = new Date('2026-12-31T23:59:59-03:00')

function status(liberado: boolean, liberaAte: Date | null, agora = AGORA) {
  return { liberado, liberaAte, agora }
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <LoginDocentesProvider>{children}</LoginDocentesProvider>
)

async function montar() {
  const r = renderHook(() => useLoginDocentes(), { wrapper })
  await act(async () => {
    await Promise.resolve()
  })
  return r
}

describe('LoginDocentesProvider (D-47)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    })
    vi.setSystemTime(AGORA)
    auth.role = 'docente'
    auth.isAvaliador = false
    auth.signOut.mockClear()
    auth.definirLoginDocentesFechado.mockClear()
    servico.obterStatusLoginDocentes.mockReset()
    servico.liberarLoginDocentes.mockReset()
    window.sessionStorage.clear()
  })
  afterEach(() => vi.useRealTimers())

  it('sem leitura ainda (ou com erro), considera liberado e não derruba ninguém', async () => {
    servico.obterStatusLoginDocentes.mockRejectedValue(new Error('rede'))
    const { result } = await montar()
    expect(result.current.liberado).toBe(true)
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('docente logado com o login já fechado: desloga e guarda o motivo', async () => {
    servico.obterStatusLoginDocentes.mockResolvedValue(status(false, FECHA))
    const { result } = await montar()
    expect(result.current.liberado).toBe(false)
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem('ppg_login_docentes_mensagem')).toBe(
      MENSAGEM_FECHAMENTO_DOCENTES,
    )
    expect(result.current.mensagem).toBe(MENSAGEM_FECHAMENTO_DOCENTES)
    act(() => result.current.limparMensagem())
    expect(result.current.mensagem).toBeNull()
    expect(window.sessionStorage.getItem('ppg_login_docentes_mensagem')).toBeNull()
  })

  it('docente avaliador (D-54) não é derrubado no fechamento: o auth passa a tratá-lo como só leitura', async () => {
    auth.isAvaliador = true
    servico.obterStatusLoginDocentes.mockResolvedValue(status(false, FECHA))
    await montar()
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(auth.definirLoginDocentesFechado).toHaveBeenLastCalledWith(true)
  })

  it('coordenador, auxiliar e capes não são derrubados com o login dos docentes fechado', async () => {
    for (const role of ['coordenador', 'suporte', 'auxiliar', 'capes']) {
      auth.role = role
      servico.obterStatusLoginDocentes.mockResolvedValue(status(false, FECHA))
      const { result, unmount } = await montar()
      expect(result.current.liberado).toBe(false)
      unmount()
    }
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('aberto às 23:59:00: no instante 23:59:59 a sessão do docente cai, sem nova leitura', async () => {
    // o servidor "anda" junto com o relógio: cada leitura devolve a hora corrente
    servico.obterStatusLoginDocentes.mockImplementation(async () => status(true, FECHA, new Date()))
    const { result } = await montar()
    expect(result.current.liberado).toBe(true)
    expect(result.current.avisoFechamento).toBe(true)
    expect(auth.signOut).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(58_000)
    })
    expect(auth.signOut).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(2_000)
    })
    expect(result.current.liberado).toBe(false)
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })

  it('usa a hora do servidor, não a do computador (relógio local adiantado não fecha antes)', async () => {
    // servidor diz 23:58:00; o computador diz 23:59:00 → deslocamento de −60 s
    servico.obterStatusLoginDocentes.mockResolvedValue(
      status(true, FECHA, new Date('2026-12-31T23:58:00-03:00')),
    )
    const { result } = await montar()
    await act(async () => {
      vi.advanceTimersByTime(59_000) // local 23:59:59, servidor 23:58:59
    })
    expect(result.current.liberado).toBe(true)
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('liberar: coordenador reabre e a leitura seguinte mostra liberado', async () => {
    auth.role = 'coordenador'
    servico.obterStatusLoginDocentes
      .mockResolvedValueOnce(status(false, FECHA, new Date('2027-01-05T12:00:00-03:00')))
      .mockResolvedValue(
        status(true, new Date('2027-12-31T23:59:59-03:00'), new Date('2027-01-05T12:00:00-03:00')),
      )
    servico.liberarLoginDocentes.mockResolvedValue({ ok: true, status: {} })
    vi.setSystemTime(new Date('2027-01-05T12:00:00-03:00'))
    const { result } = await montar()
    expect(result.current.liberado).toBe(false)

    await act(async () => {
      await result.current.liberar()
    })
    expect(servico.liberarLoginDocentes).toHaveBeenCalledWith({ role: 'coordenador' })
    expect(result.current.liberado).toBe(true)
    expect(result.current.rotuloFechamento).toBe('31/12/2027 às 23:59:59')
  })

  it('relê o estado a cada minuto', async () => {
    servico.obterStatusLoginDocentes.mockResolvedValue(status(true, null))
    await montar()
    const antes = servico.obterStatusLoginDocentes.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    expect(servico.obterStatusLoginDocentes.mock.calls.length).toBeGreaterThan(antes)
  })
})

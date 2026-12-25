import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Dados 100% fictícios.
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  registrarLog: vi.fn(),
}))

vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }))
vi.mock('./logs', () => ({ registrarLog: mocks.registrarLog }))

import { usuariosService } from './usuarios'

describe('usuariosService.definirAvaliador (H-42, D-54)', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.registrarLog.mockReset()
  })

  it('chama a função definir_avaliador e registra no log', async () => {
    mocks.rpc.mockResolvedValue({ error: null })
    await usuariosService.definirAvaliador('uid-ficticio', true)
    expect(mocks.rpc).toHaveBeenCalledWith('definir_avaliador', {
      p_alvo: 'uid-ficticio',
      p_avaliador: true,
    })
    expect(mocks.registrarLog).toHaveBeenCalledWith(
      expect.objectContaining({
        entidade: 'usuarios',
        entidade_id: 'uid-ficticio',
        detalhes: { operacao: 'definir_avaliador', avaliador: true },
      }),
    )
  })

  it('erro do banco (sem permissão) vira exceção e não registra log', async () => {
    mocks.rpc.mockResolvedValue({ error: { message: 'Sem permissão para definir avaliadores.' } })
    await expect(usuariosService.definirAvaliador('uid-ficticio', false)).rejects.toThrow(
      'Sem permissão para definir avaliadores.',
    )
    expect(mocks.registrarLog).not.toHaveBeenCalled()
  })
})

describe('migração docente_avaliador (D-54)', () => {
  const sql = readFileSync(
    resolve(__dirname, '../../supabase/migrations/20261223130000_docente_avaliador.sql'),
    'utf8',
  )

  it('só suporte e coordenador marcam, e só docente pode ser marcado', () => {
    expect(sql).toContain("get_user_role() NOT IN ('suporte', 'coordenador')")
    expect(sql).toContain("v_papel_alvo <> 'docente'")
  })

  it('o gatilho impede a marca por UPDATE direto e limpa quando o papel deixa de ser docente', () => {
    expect(sql).toContain("current_setting('ppg.definindo_avaliador', true)")
    expect(sql).toContain('NEW.avaliador := false')
  })

  it('fechamento anual: o avaliador entra no login e vale como capes (só lê)', () => {
    expect(sql).toMatch(/NOT coalesce\(v_avaliador, false\) AND public\.docentes_login_fechado\(\)/)
    expect(sql).toMatch(/IF coalesce\(v_avaliador, false\) THEN\s+RETURN 'capes'/)
    // preserva o caso senha_pendente que já está em produção (D-48)
    expect(sql).toContain("RETURN 'senha_pendente'")
  })
})

describe('migração reset_senha_coordenacao (D-60)', () => {
  const sql = readFileSync(
    resolve(__dirname, '../../supabase/migrations/20261225120000_reset_senha_coordenacao.sql'),
    'utf8',
  )

  it('coordenador abre pedido e recebe senha provisória; suporte não', () => {
    expect(sql.match(/p\.role IN \('docente', 'auxiliar', 'coordenador'\)/g)).toHaveLength(2)
    expect(sql).toContain("v_alvo.role NOT IN ('docente', 'auxiliar', 'coordenador')")
  })

  it('a troca é obrigatória para o coordenador e preserva o avaliador (D-54)', () => {
    expect(sql).toContain("v_pendente IS NOT NULL AND v_role <> 'suporte'")
    expect(sql).toMatch(/IF coalesce\(v_avaliador, false\) THEN\s+RETURN 'capes'/)
    expect(sql).toContain('OR v_autor.senha_provisoria_em IS NOT NULL')
  })
})

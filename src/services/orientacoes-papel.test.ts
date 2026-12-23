import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ErroDeValidacao } from '@/lib/erros'

// Dados 100% fictícios.
const banco = vi.hoisted(() => ({
  discente: { docente_orientador_id: null as number | null },
  orientacoes: [] as any[],
}))

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: () => ({
        eq: () =>
          tabela === 'discentes'
            ? { maybeSingle: () => Promise.resolve({ data: banco.discente, error: null }) }
            : Promise.resolve({ data: banco.orientacoes, error: null }),
      }),
    }),
  },
}))

import { validarPapelAntesDeSalvar } from './orientacoes'

beforeEach(() => {
  banco.discente = { docente_orientador_id: null }
  banco.orientacoes = []
})

const novo = (extra: Record<string, any> = {}) => ({
  docente_id: 10,
  discente_id: 1,
  tipo: 'Mestrado',
  papel_orientacao: 'orientador' as const,
  ...extra,
})

describe('D-52 — validarPapelAntesDeSalvar', () => {
  it('orientação nova como orientador grava a flag true e tira os campos de tela', async () => {
    const r: any = await validarPapelAntesDeSalvar(novo(), null)
    expect(r.flag_orientador_principal).toBe(true)
    expect(r).not.toHaveProperty('papel_orientacao')
    expect(r).not.toHaveProperty('papel_inicial')
  })

  it('coorientador de discente com outro orientador grava a flag false', async () => {
    banco.discente = { docente_orientador_id: 20 }
    const r: any = await validarPapelAntesDeSalvar(novo({ papel_orientacao: 'coorientador' }), null)
    expect(r.flag_orientador_principal).toBe(false)
  })

  it('orientador de discente que já tem outro principal lança ErroDeValidacao', async () => {
    banco.discente = { docente_orientador_id: 20 }
    await expect(validarPapelAntesDeSalvar(novo(), null)).rejects.toBeInstanceOf(ErroDeValidacao)
  })

  it('coorientador sem orientador principal no cadastro lança ErroDeValidacao', async () => {
    await expect(
      validarPapelAntesDeSalvar(novo({ papel_orientacao: 'coorientador' }), null),
    ).rejects.toBeInstanceOf(ErroDeValidacao)
  })

  it('edição sem mudar o papel não mexe na flag que já estava gravada', async () => {
    banco.discente = { docente_orientador_id: 20 }
    const r: any = await validarPapelAntesDeSalvar(
      novo({
        papel_orientacao: 'coorientador',
        papel_inicial: 'coorientador',
        flag_orientador_principal: false,
      }),
      9,
    )
    expect(r.flag_orientador_principal).toBe(false)
    expect(r).not.toHaveProperty('papel_inicial')
  })

  it('edição que muda o papel regrava a flag', async () => {
    banco.discente = { docente_orientador_id: 10 }
    const r: any = await validarPapelAntesDeSalvar(
      novo({
        papel_orientacao: 'orientador',
        papel_inicial: 'coorientador',
        flag_orientador_principal: false,
      }),
      9,
    )
    expect(r.flag_orientador_principal).toBe(true)
  })

  it('sem papel no payload (gravação fora do formulário) não valida nem mexe na flag', async () => {
    const r: any = await validarPapelAntesDeSalvar({ docente_id: 10, discente_id: 1 }, null)
    expect(r).toEqual({ docente_id: 10, discente_id: 1 })
  })
})

describe('D-55 — pós-doutorado liga a um pesquisador', () => {
  const posDoc = (extra: Record<string, any> = {}) => ({
    docente_id: 10,
    pesquisador_id: 5,
    discente_id: 99,
    tipo: 'Pós-Doutorado',
    papel_orientacao: 'supervisor' as const,
    ...extra,
  })

  it('grava o pesquisador, zera o discente e a flag de responsável', async () => {
    const r: any = await validarPapelAntesDeSalvar(posDoc(), null)
    expect(r.pesquisador_id).toBe(5)
    expect(r.discente_id).toBeNull()
    expect(r.flag_orientador_principal).toBe(true)
    expect(r).not.toHaveProperty('papel_orientacao')
  })

  it('sem pesquisador lança ErroDeValidacao', async () => {
    await expect(
      validarPapelAntesDeSalvar(posDoc({ pesquisador_id: null }), null),
    ).rejects.toBeInstanceOf(ErroDeValidacao)
  })

  it('pós-doutorado com papel diferente de Supervisor lança ErroDeValidacao', async () => {
    await expect(
      validarPapelAntesDeSalvar(posDoc({ papel_orientacao: 'orientador' }), null),
    ).rejects.toBeInstanceOf(ErroDeValidacao)
  })

  it('Supervisor em orientação de mestrado lança ErroDeValidacao', async () => {
    await expect(
      validarPapelAntesDeSalvar(
        { docente_id: 10, discente_id: 1, tipo: 'Mestrado', papel_orientacao: 'supervisor' },
        null,
      ),
    ).rejects.toBeInstanceOf(ErroDeValidacao)
  })

  it('nos outros tipos o pesquisador é sempre limpo', async () => {
    const r: any = await validarPapelAntesDeSalvar(
      {
        docente_id: 10,
        discente_id: 1,
        tipo: 'Mestrado',
        pesquisador_id: 5,
        papel_orientacao: 'orientador',
      },
      null,
    )
    expect(r.pesquisador_id).toBeNull()
  })
})

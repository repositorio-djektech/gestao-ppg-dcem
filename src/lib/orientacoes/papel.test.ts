import { describe, it, expect } from 'vitest'
import {
  flagDoPapel,
  opcoesDePapel,
  papelAoMudarTipo,
  papelDaOrientacao,
  validarPapelOrientacao,
  type EntradaValidacaoPapel,
} from './papel'

// Dados 100% fictícios.
const A = 10 // docente que está salvando
const B = 20 // outro docente

const base: EntradaValidacaoPapel = {
  papel: 'orientador',
  docenteId: A,
  tipo: 'Mestrado',
  orientadorDoDiscenteId: null,
  outras: [],
}
const nomes = (id: number) => ({ [A]: 'Docente Alfa', [B]: 'Docente Beta' })[id]

describe('D-52 — papel mostrado em registro já gravado', () => {
  const discentes = [
    { id: 1, docente_orientador_id: B },
    { id: 2, docente_orientador_id: null },
  ]
  it('flag false de quem não é o orientador do discente = coorientador', () => {
    expect(
      papelDaOrientacao(
        { docente_id: A, discente_id: 1, flag_orientador_principal: false },
        discentes,
      ),
    ).toBe('coorientador')
  })
  it('flag true = orientador', () => {
    expect(
      papelDaOrientacao(
        { docente_id: B, discente_id: 1, flag_orientador_principal: true },
        discentes,
      ),
    ).toBe('orientador')
  })
  it('flag false sem orientador no discente continua orientador (é como os indicadores contam)', () => {
    expect(
      papelDaOrientacao(
        { docente_id: A, discente_id: 2, flag_orientador_principal: false },
        discentes,
      ),
    ).toBe('orientador')
  })
  it('flag false do próprio orientador do discente = orientador', () => {
    expect(
      papelDaOrientacao(
        { docente_id: B, discente_id: 1, flag_orientador_principal: false },
        discentes,
      ),
    ).toBe('orientador')
  })
  it('a flag gravada é true só para orientador', () => {
    expect(flagDoPapel('orientador')).toBe(true)
    expect(flagDoPapel('coorientador')).toBe(false)
  })
})

describe('D-52 — Orientador bloqueado quando o discente já tem outro principal', () => {
  it('libera discente sem orientador e sem outra orientação principal', () => {
    expect(validarPapelOrientacao(base)).toEqual({ ok: true })
  })

  it('bloqueia quando o cadastro do discente aponta outro docente, citando o nome', () => {
    const r = validarPapelOrientacao({
      ...base,
      orientadorDoDiscenteId: B,
      nomeDoOrientador: nomes,
    })
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.mensagem).toContain('Docente Beta')
    expect(r.ok === false && r.mensagem).toContain('tela Discentes')
  })

  it('libera quando o orientador do cadastro é o próprio docente', () => {
    expect(validarPapelOrientacao({ ...base, orientadorDoDiscenteId: A })).toEqual({ ok: true })
  })

  it('bloqueia quando outro docente tem orientação principal do mesmo nível, mesmo sem orientador no cadastro', () => {
    const r = validarPapelOrientacao({
      ...base,
      outras: [{ id: 5, docente_id: B, tipo: 'Mestrado', flag_orientador_principal: true }],
    })
    expect(r.ok).toBe(false)
  })

  it('não bloqueia por orientação principal de outro nível (mestrado × doutorado)', () => {
    expect(
      validarPapelOrientacao({
        ...base,
        tipo: 'Doutorado',
        outras: [{ id: 5, docente_id: B, tipo: 'Mestrado', flag_orientador_principal: true }],
      }),
    ).toEqual({ ok: true })
  })

  it('não bloqueia por orientação principal cancelada (orientador anterior, D-23)', () => {
    expect(
      validarPapelOrientacao({
        ...base,
        outras: [
          {
            id: 5,
            docente_id: B,
            tipo: 'Mestrado',
            flag_orientador_principal: true,
            cancelado: true,
          },
          {
            id: 6,
            docente_id: B,
            tipo: 'Mestrado',
            flag_orientador_principal: true,
            status: 'cancelado',
          },
        ],
      }),
    ).toEqual({ ok: true })
  })

  it('não conta a própria orientação em edição nem a coorientação de outro docente', () => {
    expect(
      validarPapelOrientacao({
        ...base,
        orientacaoId: 7,
        outras: [
          { id: 7, docente_id: B, tipo: 'Mestrado', flag_orientador_principal: true },
          { id: 8, docente_id: B, tipo: 'Mestrado', flag_orientador_principal: false },
        ],
      }),
    ).toEqual({ ok: true })
  })
})

describe('D-52 — Coorientador exige orientador principal registrado em Discentes', () => {
  const coor: EntradaValidacaoPapel = { ...base, papel: 'coorientador' }

  it('bloqueia quando o discente não tem orientador principal', () => {
    const r = validarPapelOrientacao(coor)
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.mensagem).toContain('Discentes')
  })

  it('bloqueia o próprio orientador principal como coorientador', () => {
    expect(validarPapelOrientacao({ ...coor, orientadorDoDiscenteId: A }).ok).toBe(false)
  })

  it('libera quando o principal do discente é outro docente', () => {
    expect(validarPapelOrientacao({ ...coor, orientadorDoDiscenteId: B })).toEqual({ ok: true })
  })
})

describe('D-52 — editar sem mudar o papel não revalida o registro antigo', () => {
  it('orientador que continua orientador passa mesmo com o cadastro apontando outro docente', () => {
    expect(
      validarPapelOrientacao({
        ...base,
        papelInicial: 'orientador',
        orientadorDoDiscenteId: B,
      }),
    ).toEqual({ ok: true })
  })

  it('mudar de coorientador para orientador é validado', () => {
    expect(
      validarPapelOrientacao({ ...base, papelInicial: 'coorientador', orientadorDoDiscenteId: B })
        .ok,
    ).toBe(false)
  })
})

describe('D-55 — papel Supervisor (pós-doutorado)', () => {
  it('pós-doutorado só oferece Supervisor; os outros tipos não oferecem', () => {
    expect(opcoesDePapel('Pós-Doutorado').map((o) => o.value)).toEqual(['supervisor'])
    expect(opcoesDePapel('Mestrado').map((o) => o.value)).toEqual(['orientador', 'coorientador'])
  })

  it('mudar o tipo ajusta o papel: pós-doutorado fixa Supervisor, sair volta a Orientador', () => {
    expect(papelAoMudarTipo('Pós-Doutorado', 'orientador')).toBe('supervisor')
    expect(papelAoMudarTipo('Mestrado', 'supervisor')).toBe('orientador')
    expect(papelAoMudarTipo('Mestrado', 'coorientador')).toBe('coorientador')
    expect(papelAoMudarTipo('Doutorado', '')).toBe('orientador')
  })

  it('a orientação de pós-doutorado é Supervisor e grava a flag de responsável', () => {
    expect(papelDaOrientacao({ tipo: 'Pós-Doutorado', docente_id: 1 }, [])).toBe('supervisor')
    expect(flagDoPapel('supervisor')).toBe(true)
  })

  it('Supervisor em outro tipo é recusado; pós-doutorado com outro papel também', () => {
    const r1 = validarPapelOrientacao({
      ...base,
      tipo: 'Mestrado',
      papel: 'supervisor',
      orientadorDoDiscenteId: null,
    })
    expect(r1.ok).toBe(false)
    const r2 = validarPapelOrientacao({
      ...base,
      tipo: 'Pós-Doutorado',
      papel: 'orientador',
      orientadorDoDiscenteId: null,
    })
    expect(r2.ok).toBe(false)
  })

  it('pós-doutorado como Supervisor passa sem olhar discente', () => {
    expect(
      validarPapelOrientacao({
        ...base,
        tipo: 'Pós-Doutorado',
        papel: 'supervisor',
        orientadorDoDiscenteId: null,
      }),
    ).toEqual({ ok: true })
  })
})

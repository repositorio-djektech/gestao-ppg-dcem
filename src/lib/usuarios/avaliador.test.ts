import { describe, it, expect } from 'vitest'
import { ehDocenteAvaliador, papelEfetivo, visaoRestritaDoDocente } from './avaliador'
import { rotuloDoPapel } from './cargo'
import { restringirRelatorioReconducaoAoDocente } from '@/lib/reconducao/escopo-docente'

describe('docente avaliador (D-54, H-42)', () => {
  it('a marca só vale para o papel docente', () => {
    expect(ehDocenteAvaliador('docente', true)).toBe(true)
    expect(ehDocenteAvaliador('docente', false)).toBe(false)
    expect(ehDocenteAvaliador('docente', undefined)).toBe(false)
    expect(ehDocenteAvaliador('auxiliar', true)).toBe(false)
    expect(ehDocenteAvaliador('capes', true)).toBe(false)
  })

  it('só o docente comum tem a visão restrita; o avaliador vê tudo', () => {
    expect(visaoRestritaDoDocente('docente', false)).toBe(true)
    expect(visaoRestritaDoDocente('docente', undefined)).toBe(true)
    expect(visaoRestritaDoDocente('docente', true)).toBe(false)
    for (const role of ['suporte', 'coordenador', 'auxiliar', 'capes']) {
      expect(visaoRestritaDoDocente(role, false)).toBe(false)
    }
  })

  it('com o login dos docentes fechado, o avaliador só lê (vale como capes)', () => {
    expect(papelEfetivo('docente', true, true)).toBe('capes')
    expect(papelEfetivo('docente', true, false)).toBe('docente')
  })

  it('o fechamento não muda o papel de quem não é avaliador', () => {
    expect(papelEfetivo('docente', false, true)).toBe('docente')
    expect(papelEfetivo('coordenador', false, true)).toBe('coordenador')
    expect(papelEfetivo('capes', true, true)).toBe('capes')
    expect(papelEfetivo(null, true, true)).toBeNull()
  })

  it('o rótulo mostra "Docente · Avaliador" só para docente marcado', () => {
    expect(rotuloDoPapel('docente', null, true)).toBe('Docente · Avaliador')
    expect(rotuloDoPapel('docente', null, false)).toBe('Docente')
    expect(rotuloDoPapel('capes', null, true)).toBe('Avaliador')
  })

  it('recondução: o avaliador recebe a lista inteira; o docente comum só a própria', () => {
    const relatorio: any = {
      resumo: {},
      avaliacoes: [{ docente_id: 1 }, { docente_id: 2 }, { docente_id: 3 }],
    }
    expect(
      restringirRelatorioReconducaoAoDocente(relatorio, 'docente', 2, true).avaliacoes,
    ).toHaveLength(3)
    expect(
      restringirRelatorioReconducaoAoDocente(relatorio, 'docente', 2, false).avaliacoes,
    ).toEqual([{ docente_id: 2 }])
    // sem cadastro vinculado, o docente comum continua sem lista
    expect(restringirRelatorioReconducaoAoDocente(relatorio, 'docente', null).avaliacoes).toEqual(
      [],
    )
  })
})

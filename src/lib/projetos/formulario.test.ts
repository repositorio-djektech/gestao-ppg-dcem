import { describe, it, expect } from 'vitest'
import { formularioDoProjeto } from './formulario'

const gravados = {
  participantes: [
    { projeto_id: 1, docente_id: 10, papel: 'coordenador' },
    { projeto_id: 1, docente_id: 11, papel: 'participante' },
    { projeto_id: 2, docente_id: 12, papel: 'coordenador' },
  ],
  discentes: [{ projeto_id: 1, discente_id: 20, papel: null }],
  iniciacoes: [
    { id: 30, projeto_id: 1 },
    { id: 31, projeto_id: null },
  ],
  pesquisadores: [{ projeto_id: 1, pesquisador_id: 40 }],
}

describe('formularioDoProjeto (H-44, D-57)', () => {
  it('leva para o formulário todos os vínculos gravados do projeto', () => {
    const form = formularioDoProjeto({ id: 1, coordenador_id: 10 }, gravados)
    expect(form.participantes_docentes).toEqual([
      { docente_id: 10, papel: 'coordenador' },
      { docente_id: 11, papel: 'participante' },
    ])
    expect(form.discentes_vinculados).toEqual([{ discente_id: 20, papel: 'participante' }])
    expect(form.iniciacoes_vinculadas_ids).toEqual([30])
    expect(form.pesquisadores_vinculados_ids).toEqual([40])
  })

  it('projeto sem participantes gravados mantém o coordenador', () => {
    const form = formularioDoProjeto({ id: 3, coordenador_id: 10 }, gravados)
    expect(form.participantes_docentes).toEqual([{ docente_id: 10, papel: 'coordenador' }])
    expect(form.pesquisadores_vinculados_ids).toEqual([])
  })

  it('lista que não carregou fica fora do formulário, para não apagar no banco', () => {
    const form = formularioDoProjeto(
      { id: 1, coordenador_id: 10 },
      { participantes: null, discentes: null, iniciacoes: null, pesquisadores: null },
    )
    expect(form).toEqual({ id: 1, coordenador_id: 10 })
  })
})

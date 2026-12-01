import { describe, expect, it } from 'vitest'
import { ehGraduacao, itemDoCurso } from './segmentos'

describe('itemDoCurso e a ficha de graduação (D-44)', () => {
  it('reconhece a ficha de graduação com ou sem acento', () => {
    expect(ehGraduacao('Graduação')).toBe(true)
    expect(ehGraduacao('graduacao')).toBe(true)
    expect(ehGraduacao('Mestrado')).toBe(false)
    expect(ehGraduacao('')).toBe(false)
  })

  it('a graduação (aluno de IC) só aparece no filtro próprio', () => {
    expect(itemDoCurso('Graduação', 'Graduação')).toBe(true)
    expect(itemDoCurso('Graduação', 'todos')).toBe(false)
    expect(itemDoCurso('Graduação', 'sem_curso')).toBe(false)
    expect(itemDoCurso('Graduação', 'Mestrado')).toBe(false)
  })

  it('mestrado, doutorado e sem curso continuam como antes', () => {
    expect(itemDoCurso('Mestrado', 'todos')).toBe(true)
    expect(itemDoCurso('Mestrado', 'Mestrado')).toBe(true)
    expect(itemDoCurso('Mestrado', 'Doutorado')).toBe(false)
    expect(itemDoCurso('Mestrado', 'Graduação')).toBe(false)
    expect(itemDoCurso('', 'sem_curso')).toBe(true)
    expect(itemDoCurso('Pós-Doutorado', 'sem_curso')).toBe(true)
    expect(itemDoCurso('', 'todos')).toBe(true)
  })
})

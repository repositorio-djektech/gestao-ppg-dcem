import { describe, expect, it } from 'vitest'
import { orientadoEhDoPrograma, tipoExigePrograma } from './programa'

describe('orientadoEhDoPrograma (D-43)', () => {
  it('aceita pelo código do curso do P²CEM (atual e antigo)', () => {
    expect(orientadoEhDoPrograma({ codigoCurso: '60045698', curso: 'qualquer' })).toBe(true)
    expect(orientadoEhDoPrograma({ codigoCurso: '90000031' })).toBe(true)
  })

  it('aceita pelo nome do curso, com ou sem prefixo e em maiúsculas', () => {
    expect(orientadoEhDoPrograma({ curso: 'Ciência e Engenharia de Materiais' })).toBe(true)
    expect(orientadoEhDoPrograma({ curso: 'CIÊNCIA E ENGENHARIA DE MATERIAIS' })).toBe(true)
    expect(orientadoEhDoPrograma({ curso: 'Mestrado em Ciência e Engenharia de Materiais' })).toBe(
      true,
    )
  })

  it('aceita as siglas do programa no nome do curso', () => {
    expect(orientadoEhDoPrograma({ curso: 'PPG-DCEM', instituicao: 'UFS' })).toBe(true)
    expect(orientadoEhDoPrograma({ curso: 'DCEM' })).toBe(true)
    expect(orientadoEhDoPrograma({ curso: 'P²CEM' })).toBe(true)
  })

  it('rejeita aluno de outro programa da UFS', () => {
    expect(
      orientadoEhDoPrograma({
        curso: 'Mestrado Em Química',
        codigoCurso: '90000005',
        instituicao: 'Universidade Federal de Sergipe',
        codigoInstituicao: '007000000008',
      }),
    ).toBe(false)
    expect(orientadoEhDoPrograma({ curso: 'Química', codigoCurso: '60019026' })).toBe(false)
  })

  it('rejeita curso homônimo de outra instituição', () => {
    expect(
      orientadoEhDoPrograma({
        curso: 'Ciência e Engenharia de Materiais',
        instituicao: 'Universidade Federal de São Carlos',
      }),
    ).toBe(false)
  })

  it('rejeita Engenharia Metalúrgica e de Materiais de outra instituição', () => {
    expect(
      orientadoEhDoPrograma({
        curso: 'Engenharia Metalúrgica e de Materiais',
        codigoCurso: '31000312',
        instituicao: 'Universidade Federal do Rio de Janeiro',
      }),
    ).toBe(false)
  })

  it('mantém (conservador) quando o currículo não informa curso nem código', () => {
    expect(orientadoEhDoPrograma({})).toBe(true)
    expect(orientadoEhDoPrograma({ curso: '', codigoCurso: '' })).toBe(true)
  })
})

describe('tipoExigePrograma', () => {
  it('só mestrado, doutorado e pós-doutorado', () => {
    expect(tipoExigePrograma('MESTRADO')).toBe(true)
    expect(tipoExigePrograma('DOUTORADO')).toBe(true)
    expect(tipoExigePrograma('POS-DOUTORADO')).toBe(true)
    expect(tipoExigePrograma('INICIACAO_CIENTIFICA')).toBe(false)
    expect(tipoExigePrograma('GRADUACAO')).toBe(false)
  })
})

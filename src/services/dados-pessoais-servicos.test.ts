import { beforeEach, describe, it, expect, vi } from 'vitest'
import { criarClienteFake } from '@/test/fake-supabase'

const estado = vi.hoisted(() => ({ client: null as any }))
vi.mock('@/lib/supabase/client', () => ({
  get supabase() {
    return estado.client
  },
}))

import { docentesService } from './docentes'
import { discentesService } from './discentes'

// Dados 100% fictícios. O que está nas colunas antigas é "valor velho": o serviço deve ignorá-lo.
function montar() {
  const fake = criarClienteFake({
    docentes: [
      { id: 1, nome: 'Docente Alfa', cpf: 'VELHO', email: 'velho', siape: 'velho' },
      { id: 2, nome: 'Docente Beta', cpf: 'VELHO2', email: 'velho2', siape: 'velho2' },
    ],
    docentes_dados_pessoais: [
      { docente_id: 1, cpf: '11111111111', email: 'alfa@teste.invalid', siape: '100' },
    ],
    discentes: [
      { id: 10, nome: 'Aluno Um', cpf: 'VELHO', cpf_informado: true },
      { id: 11, nome: 'Aluno Dois', cpf: '', cpf_informado: true },
    ],
    discentes_dados_pessoais: [{ discente_id: 10, cpf: '22222222222' }],
  })
  estado.client = fake.client
  return fake
}

describe('docentesService com dados pessoais (D-49)', () => {
  beforeEach(() => {
    montar()
  })

  it('lista com os dados da tabela própria e vazio para quem não tem linha legível', async () => {
    const lista = await docentesService.list()
    const alfa = lista.find((d) => d.id === 1)!
    const beta = lista.find((d) => d.id === 2)!
    expect(alfa).toMatchObject({ cpf: '11111111111', email: 'alfa@teste.invalid', siape: '100' })
    expect(beta).toMatchObject({ cpf: '', email: '', siape: '' })
  })

  it('getById junta o dado pessoal', async () => {
    expect(await docentesService.getById(1)).toMatchObject({ cpf: '11111111111' })
  })

  it('update grava CPF, e-mail e SIAPE na tabela própria e não toca nas colunas antigas', async () => {
    const { tabelas, chamadas } = montar()
    const r = await docentesService.update(2, {
      nome: 'Docente Beta Novo',
      cpf: '333.333.333-33',
      email: 'beta@teste.invalid',
      siape: '200',
    })
    expect(r).toMatchObject({
      nome: 'Docente Beta Novo',
      cpf: '33333333333',
      email: 'beta@teste.invalid',
    })
    const upd = chamadas.find((c) => c.tabela === 'docentes' && c.op === 'update')!
    expect(upd.payload).toEqual({ nome: 'Docente Beta Novo' })
    expect(tabelas.docentes_dados_pessoais.find((l) => l.docente_id === 2)).toMatchObject({
      cpf: '33333333333',
      siape: '200',
    })
    expect(tabelas.docentes.find((d) => d.id === 2)!.cpf).toBe('VELHO2')
  })

  it('create separa os dados pessoais e grava a linha com o id novo', async () => {
    const { tabelas, chamadas } = montar()
    const r = await docentesService.create({ nome: 'Docente Gama', cpf: '44444444444' })
    const ins = chamadas.find((c) => c.tabela === 'docentes' && c.op === 'insert')!
    expect(ins.payload).toEqual({ nome: 'Docente Gama' })
    expect(tabelas.docentes_dados_pessoais.some((l) => l.docente_id === r.id)).toBe(true)
    expect(r.cpf).toBe('44444444444')
  })
})

describe('discentesService com CPF em tabela própria (D-49)', () => {
  beforeEach(() => {
    montar()
  })

  it('lista o CPF só de quem tem linha legível e mantém o indicador aberto', async () => {
    const lista = await discentesService.list()
    expect(lista.find((d) => d.id === 10)).toMatchObject({
      cpf: '22222222222',
      cpf_informado: true,
    })
    expect(lista.find((d) => d.id === 11)).toMatchObject({ cpf: '', cpf_informado: true })
  })

  it('update de outro campo, sem CPF no item, não mexe na tabela de dados pessoais', async () => {
    const { chamadas } = montar()
    await discentesService.update(10, { nome: 'Aluno Um Novo' })
    expect(chamadas.some((c) => c.tabela === 'discentes_dados_pessoais' && c.op !== 'select')).toBe(
      false,
    )
  })

  it('update com CPF grava na tabela própria e não envia cpf à tabela aberta', async () => {
    const { tabelas, chamadas } = montar()
    await discentesService.update(11, { nome: 'Aluno Dois', cpf: '555.555.555-55' })
    const upd = chamadas.find((c) => c.tabela === 'discentes' && c.op === 'update')!
    expect(upd.payload).not.toHaveProperty('cpf')
    expect(tabelas.discentes_dados_pessoais.find((l) => l.discente_id === 11)?.cpf).toBe(
      '55555555555',
    )
  })

  it('create grava o CPF depois de criar o discente', async () => {
    const { tabelas } = montar()
    const r = await discentesService.create({ nome: 'Aluno Tres', cpf: '66666666666' })
    expect(tabelas.discentes_dados_pessoais.find((l) => l.discente_id === r.id)?.cpf).toBe(
      '66666666666',
    )
  })
})

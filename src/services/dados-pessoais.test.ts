import { describe, it, expect, vi } from 'vitest'
import { criarClienteFake } from '@/test/fake-supabase'
import {
  CAMPOS_PESSOAIS_DOCENTE,
  camposPessoaisAlterados,
  CAMPOS_PESSOAIS_DISCENTE,
  ErroDadosPessoais,
  gravarDadosDiscente,
  gravarDadosDocente,
  lerDadosDiscentes,
  lerDadosDocentes,
  mesclarDiscente,
  mesclarDocente,
  separarDadosPessoais,
} from './dados-pessoais'

// Dados 100% fictícios.
describe('Dados pessoais em tabelas próprias (D-49, H-38)', () => {
  describe('separarDadosPessoais', () => {
    it('tira CPF, e-mail e SIAPE do docente e normaliza (dígitos, vazio vira null)', () => {
      const { base, pessoal } = separarDadosPessoais(
        { nome: 'Docente Alfa', cpf: '111.111.111-11', email: '  a@teste.invalid ', siape: '' },
        CAMPOS_PESSOAIS_DOCENTE,
      )
      expect(base).toEqual({ nome: 'Docente Alfa' })
      expect(pessoal).toEqual({ cpf: '11111111111', email: 'a@teste.invalid', siape: null })
    })

    it('devolve pessoal nulo quando o item não traz nenhum campo pessoal', () => {
      const { base, pessoal } = separarDadosPessoais(
        { nome: 'Aluno Alfa' },
        CAMPOS_PESSOAIS_DISCENTE,
      )
      expect(base).toEqual({ nome: 'Aluno Alfa' })
      expect(pessoal).toBeNull()
    })

    it('só leva ao banco os campos que vieram (atualização parcial)', () => {
      const { pessoal } = separarDadosPessoais(
        { email: 'b@teste.invalid' },
        CAMPOS_PESSOAIS_DOCENTE,
      )
      expect(pessoal).toEqual({ email: 'b@teste.invalid' })
    })
  })

  describe('camposPessoaisAlterados (log sem valores)', () => {
    const antes = { cpf: '11111111111', email: 'a@teste.invalid', siape: '100', nome: 'X' }

    it('lista só os campos que mudaram e ignora diferenças de formatação', () => {
      expect(
        camposPessoaisAlterados(antes, {
          cpf: '111.111.111-11',
          email: 'novo@teste.invalid',
          siape: '100',
        }),
      ).toEqual(['email'])
    })

    it('não devolve nada quando nada pessoal mudou', () => {
      expect(camposPessoaisAlterados(antes, { ...antes, nome: 'Y' })).toEqual([])
    })

    it('em cadastro novo, devolve os campos preenchidos e nunca os valores', () => {
      const r = camposPessoaisAlterados(null, { cpf: '22222222222', email: '', siape: '5' })
      expect(r).toEqual(['cpf', 'siape'])
      expect(JSON.stringify(r)).not.toContain('2222')
    })
  })

  describe('leitura', () => {
    it('monta o mapa por docente com texto vazio no lugar de null', async () => {
      const { client } = criarClienteFake({
        docentes_dados_pessoais: [{ docente_id: 1, cpf: '11111111111', email: null, siape: '123' }],
      })
      const mapa = await lerDadosDocentes(undefined, client)
      expect(mapa.get(1)).toEqual({ cpf: '11111111111', email: '', siape: '123' })
      expect(mapa.get(2)).toBeUndefined()
    })

    it('filtra por ids quando pedido', async () => {
      const { client } = criarClienteFake({
        discentes_dados_pessoais: [
          { discente_id: 1, cpf: '11111111111' },
          { discente_id: 2, cpf: '22222222222' },
        ],
      })
      const mapa = await lerDadosDiscentes([2], client)
      expect([...mapa.keys()]).toEqual([2])
    })

    it('propaga o erro do banco', async () => {
      const { client } = criarClienteFake(
        {},
        { erroEm: { tabela: 'docentes_dados_pessoais', op: 'select', mensagem: 'falhou' } },
      )
      await expect(lerDadosDocentes(undefined, client)).rejects.toMatchObject({ message: 'falhou' })
    })
  })

  describe('mesclagem', () => {
    it('sobrepõe o valor antigo da tabela aberta, mesmo quando não há dado pessoal', () => {
      const docente = { id: 1, nome: 'Docente Alfa', cpf: 'ANTIGO', email: 'antigo', siape: '9' }
      expect(mesclarDocente(docente, undefined)).toMatchObject({ cpf: '', email: '', siape: '' })
      expect(mesclarDocente(docente, { cpf: '1', email: 'e', siape: 's' })).toMatchObject({
        cpf: '1',
        email: 'e',
        siape: 's',
      })
      expect(mesclarDiscente({ id: 1, cpf: 'ANTIGO' }, undefined).cpf).toBe('')
    })
  })

  describe('gravação', () => {
    it('atualiza a linha existente', async () => {
      const { client, tabelas } = criarClienteFake({
        docentes_dados_pessoais: [{ docente_id: 1, cpf: '11111111111', email: null, siape: null }],
      })
      await gravarDadosDocente(1, { email: 'novo@teste.invalid' }, client)
      expect(tabelas.docentes_dados_pessoais).toHaveLength(1)
      expect(tabelas.docentes_dados_pessoais[0]).toMatchObject({
        cpf: '11111111111',
        email: 'novo@teste.invalid',
      })
    })

    it('cria a linha quando ela não existe', async () => {
      const { client, tabelas } = criarClienteFake({ discentes_dados_pessoais: [] })
      await gravarDadosDiscente(7, { cpf: '33333333333' }, client)
      expect(tabelas.discentes_dados_pessoais[0]).toMatchObject({
        discente_id: 7,
        cpf: '33333333333',
      })
    })

    it('valor vazio numa linha que não existe não cria nada', async () => {
      const { client, tabelas, chamadas } = criarClienteFake({ discentes_dados_pessoais: [] })
      await gravarDadosDiscente(7, { cpf: null }, client)
      expect(tabelas.discentes_dados_pessoais).toHaveLength(0)
      expect(chamadas.some((c) => c.op === 'insert')).toBe(false)
    })

    it('limpar o CPF mantém a linha com valor nulo (o orientador não pode apagar a linha)', async () => {
      const { client, tabelas, chamadas } = criarClienteFake({
        discentes_dados_pessoais: [{ discente_id: 7, cpf: '33333333333' }],
      })
      await gravarDadosDiscente(7, { cpf: null }, client)
      expect(tabelas.discentes_dados_pessoais[0].cpf).toBeNull()
      expect(chamadas.some((c) => c.op === 'delete')).toBe(false)
    })

    it('traduz CPF duplicado (23505) e falta de permissão (42501)', async () => {
      const falha = (code: string) => ({
        from: () => ({
          update: () => ({ eq: () => ({ select: async () => ({ data: [], error: { code } }) }) }),
          insert: async () => ({ error: { code } }),
        }),
      })
      await expect(gravarDadosDocente(1, { cpf: '1' }, falha('23505'))).rejects.toThrow(
        /já existe um cadastro com este cpf/i,
      )
      const erro = await gravarDadosDiscente(1, { cpf: '1' }, falha('42501')).catch((e) => e)
      expect(erro).toBeInstanceOf(ErroDadosPessoais)
      expect(erro.message).toMatch(/permissão/i)
    })

    it('na criação não pede retorno (o docente não lê o CPF de discente sem orientador)', async () => {
      const insert = vi.fn(async () => ({ error: null }))
      const client = {
        from: () => ({
          update: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }),
          insert,
        }),
      }
      await gravarDadosDiscente(9, { cpf: '44444444444' }, client)
      expect(insert).toHaveBeenCalledWith({ discente_id: 9, cpf: '44444444444' })
    })
  })
})

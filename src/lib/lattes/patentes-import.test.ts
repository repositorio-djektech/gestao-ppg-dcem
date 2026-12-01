/**
 * Patentes no import do Lattes (relato do docente: "as duas patentes não foram recuperadas").
 * Duas causas: o parser lia atributos que o XML não tem (o ano de depósito e de concessão ficavam
 * sempre vazios) e a gravação não vinculava a patente ao docente (D-27: sem vínculo ele não a vê).
 * Dados fictícios no cliente em memória; o parser usa os currículos de homologação de docs/.
 */
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { criarClienteFake } from '@/test/fake-supabase'
import { anoDeDataLattes, decodificarXmlArrayBuffer, parseLattesXml } from './parser'
import {
  converterLattesPatente,
  converterLattesProducaoTecnica,
  gravarPatentes,
  gravarProducaoTecnica,
  type PatenteParaGravar,
} from './gravar'

function ler(arquivo: string, inicio: number, fim: number): any {
  const buf = fs.readFileSync(arquivo)
  const xml = decodificarXmlArrayBuffer(
    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
  )
  return parseLattesXml(xml, arquivo, inicio, fim)
}

describe('anoDeDataLattes', () => {
  it('lê DDMMAAAA e AAAA; vazio ou inválido vira null', () => {
    expect(anoDeDataLattes('28032005')).toBe(2005)
    expect(anoDeDataLattes('2019')).toBe(2019)
    expect(anoDeDataLattes('')).toBeNull()
    expect(anoDeDataLattes(null)).toBeNull()
    expect(anoDeDataLattes('123')).toBeNull()
  })
})

describe('Parser: patentes dos currículos reais', () => {
  it('lê o ano de depósito (antes ficava sempre vazio)', () => {
    const r = ler('docs/3104369029830651.xml', 1990, 2030)
    expect(r.patentes.length).toBeGreaterThan(0)
    expect(r.patentes.some((p: any) => p.ano_deposito)).toBe(true)
  })

  it('patente concedida dentro da janela entra mesmo com depósito e desenvolvimento anteriores', () => {
    const ampla = ler('docs/0053610145197408.xml', 1990, 2030).patentes
    const concedidas = ampla.filter((p: any) => p.ano_concessao)
    expect(concedidas.length).toBeGreaterThan(0)
    const alvo = concedidas[0]
    // janela que contém só o ano da concessão
    const estreita = ler('docs/0053610145197408.xml', alvo.ano_concessao, alvo.ano_concessao)
    expect(estreita.patentes.some((p: any) => p.titulo === alvo.titulo)).toBe(true)
  })
})

describe('Conversão: o dono do currículo acompanha a patente e a produção técnica', () => {
  it('patente concedida: status, ano de depósito e dono', () => {
    const pat = converterLattesPatente(
      {
        titulo: 'Patente Ficticia',
        ano_deposito: 2021,
        ano_concessao: 2024,
        numero_registro: 'BR1',
      } as any,
      { id_lattes: '1111222233334444', nome: 'Docente Alfa Teste' },
    )
    expect(pat.status).toBe('Concessão')
    expect(pat.ano_deposito).toBe(2021)
    expect(pat.docente_identificador).toBe('1111222233334444')
  })

  it('sem depósito usa a concessão como ano', () => {
    const pat = converterLattesPatente({ titulo: 'X', ano_concessao: 2023 } as any)
    expect(pat.ano_deposito).toBe(2023)
  })

  it('produção técnica leva o dono', () => {
    const pt = converterLattesProducaoTecnica(
      { titulo: 'Software Ficticio', ano: 2024, tipo: 'SOFTWARE' } as any,
      { id_lattes: '1111222233334444', nome: 'Docente Alfa Teste' },
    )
    expect(pt.docente_nome).toBe('Docente Alfa Teste')
  })
})

const DOCENTE = { id: 10, nome: 'Docente Alfa Teste', id_lattes: '1111222233334444' }
const patente = (extra: Partial<PatenteParaGravar> = {}): PatenteParaGravar => ({
  titulo: 'Patente Ficticia de Materiais',
  status: 'Concessão',
  autores: 'Docente Alfa Teste',
  inpi: 'BR102020000001',
  ano_deposito: 2020,
  docente_identificador: '1111222233334444',
  docente_nome: 'Docente Alfa Teste',
  ...extra,
})

describe('gravarPatentes: vínculo com o docente (D-27)', () => {
  it('patente nova nasce vinculada ao dono do currículo e grava o ano de depósito', async () => {
    const { client, tabelas } = criarClienteFake({ docentes: [DOCENTE] })
    const res = await gravarPatentes([patente()], client)
    expect(res.erros).toEqual([])
    expect(res.contagem.inseridos).toBe(1)
    expect(tabelas.patentes[0].ano_deposito).toBe(2020)
    expect(tabelas.patentes_docentes).toEqual([
      expect.objectContaining({ patente_id: tabelas.patentes[0].id, docente_id: 10 }),
    ])
    expect(res.vinculos).toBe(1)
  })

  it('patente que já existia sem vínculo passa a ser do docente e é atualizada', async () => {
    const { client, tabelas } = criarClienteFake({
      docentes: [DOCENTE],
      patentes: [
        {
          id: 3,
          titulo: 'Patente Ficticia de Materiais',
          inpi: 'BR102020000001',
          status: 'Pendente',
        },
      ],
    })
    const res = await gravarPatentes([patente()], client)
    expect(res.contagem.atualizados).toBe(1)
    expect(tabelas.patentes_docentes).toHaveLength(1)
    expect(tabelas.patentes[0].status).toBe('Concessão')
  })

  it('reimportar não duplica nem o registro nem o vínculo', async () => {
    const { client, tabelas } = criarClienteFake({ docentes: [DOCENTE] })
    await gravarPatentes([patente()], client)
    await gravarPatentes([patente()], client)
    expect(tabelas.patentes).toHaveLength(1)
    expect(tabelas.patentes_docentes).toHaveLength(1)
  })

  it('docente logado só vincula a si mesmo', async () => {
    const outro = { id: 11, nome: 'Docente Beta Teste', id_lattes: '9999888877776666' }
    const { client, tabelas } = criarClienteFake({ docentes: [DOCENTE, outro] })
    await gravarPatentes(
      [patente({ docente_identificador: '9999888877776666', docente_nome: 'Docente Beta Teste' })],
      client,
      undefined,
      { papelUsuario: 'docente', docenteIdUsuario: 10 },
    )
    expect(tabelas.patentes).toHaveLength(1)
    expect(tabelas.patentes_docentes ?? []).toHaveLength(0)
  })

  it('UPDATE barrado por RLS aparece como erro (antes contava como atualizado)', async () => {
    const { client } = criarClienteFake(
      {
        docentes: [DOCENTE],
        patentes: [
          {
            id: 3,
            titulo: 'Patente Ficticia de Materiais',
            inpi: 'BR102020000001',
            status: 'Pendente',
          },
        ],
      },
      { bloquearUpdateEm: ['patentes'] },
    )
    const res = await gravarPatentes([patente()], client)
    expect(res.contagem.atualizados).toBe(0)
    expect(res.erros.length).toBeGreaterThan(0)
  })
})

describe('gravarProducaoTecnica: vínculo com o docente (D-27)', () => {
  it('produção técnica nova nasce vinculada ao dono do currículo', async () => {
    const { client, tabelas } = criarClienteFake({ docentes: [DOCENTE] })
    const res = await gravarProducaoTecnica(
      [
        {
          titulo: 'Software Ficticio',
          ano: 2024,
          autores: 'Docente Alfa Teste',
          tipo: 'Software',
          docente_identificador: '1111222233334444',
          docente_nome: 'Docente Alfa Teste',
        },
      ],
      client,
    )
    expect(res.erros).toEqual([])
    expect(tabelas.producao_tecnica_docentes).toHaveLength(1)
    expect(res.vinculos).toBe(1)
  })
})

/**
 * A Edge Function `relatorio-lacunas` tem cópia das regras (ela não importa de src/). Este teste
 * trava a divergência: as duas listas de regras precisam ter os mesmos ids, e a função precisa ler
 * as colunas que as regras novas usam (D-46).
 */
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import {
  REGRAS_DOCENTES,
  REGRAS_DISCENTES,
  REGRAS_PUBLICACOES,
  REGRAS_ORIENTACOES,
  REGRAS_PROJETOS_PESQUISA,
  REGRAS_EVENTOS,
  REGRAS_MOBILIDADE,
  REGRAS_PATENTES,
  REGRAS_PREMIACOES,
  REGRAS_PRODUCAO_TECNICA,
} from './regras'

const fonteEdge = readFileSync('supabase/functions/relatorio-lacunas/index.ts', 'utf8')

const idsLocais = [
  ...REGRAS_DOCENTES,
  ...REGRAS_DISCENTES,
  ...REGRAS_PUBLICACOES,
  ...REGRAS_ORIENTACOES,
  ...REGRAS_PROJETOS_PESQUISA,
  ...REGRAS_EVENTOS,
  ...REGRAS_MOBILIDADE,
  ...REGRAS_PATENTES,
  ...REGRAS_PREMIACOES,
  ...REGRAS_PRODUCAO_TECNICA,
].map((r) => r.id)

const idsEdge = [...fonteEdge.matchAll(/^\s+id: '([a-z0-9_]+)',$/gm)].map((m) => m[1])

describe('Edge Function relatorio-lacunas × regras locais', () => {
  it('tem as mesmas regras (mesmos ids)', () => {
    expect([...idsEdge].sort()).toEqual([...idsLocais].sort())
  })

  it('lê as colunas usadas pelas regras de JDP e de datas da orientação', () => {
    for (const coluna of [
      'jdp_desde',
      'ano_doutorado',
      'ano_conclusao',
      'tipo_curso',
      'cancelado',
      'flag_orientador_principal',
      'pesquisador_id',
    ]) {
      expect(fonteEdge).toContain(coluna)
    }
  })
})

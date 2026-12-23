/**
 * D-55: confere a estrutura da migração e do script de dados de pesquisadores (texto), já que o
 * SQL não roda nos testes. Protege as garantias combinadas: sem CPF, RLS, backup, gatilho.
 */
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'

// Sem os comentários (`-- ...`): eles citam CPF e o DROP do plano de volta
const semComentarios = (sql: string) => sql.replace(/--.*$/gm, '')
const migracao = semComentarios(
  readFileSync('supabase/migrations/20261223140000_pesquisadores.sql', 'utf8'),
)
const script = semComentarios(
  readFileSync('supabase/scripts/20261223_h43_migrar_posdoc_para_pesquisadores.sql', 'utf8'),
)

describe('migração 20261223140000_pesquisadores', () => {
  it('cria a tabela com RLS ligada e sem dados pessoais (CPF)', () => {
    expect(migracao).toMatch(/CREATE TABLE IF NOT EXISTS public\.pesquisadores/i)
    expect(migracao).toMatch(/ALTER TABLE public\.pesquisadores ENABLE ROW LEVEL SECURITY/i)
    expect(migracao.toLowerCase()).not.toContain('cpf')
  })

  it('docente não exclui: a política de delete é só da equipe', () => {
    expect(migracao).toMatch(/pesquisadores_delete[\s\S]*is_admin_staff/i)
  })

  it('liga orientações e coautorias ao pesquisador e amplia o CHECK do tipo', () => {
    expect(migracao).toMatch(/orientacoes[\s\S]*pesquisador_id/i)
    expect(migracao).toMatch(/orientacoes_discente_ou_pesquisador/)
    expect(migracao).toMatch(/publicacoes_coautores_programa[\s\S]*pesquisador_id/i)
    expect(migracao).toContain("'pesquisador'")
  })

  it('o gatilho recusa Pós-Doutorado em Discentes, com search_path fixo', () => {
    expect(migracao).toMatch(/trg_discentes_sem_posdoc/)
    expect(migracao).toMatch(/SET search_path\s*=\s*public/i)
  })

  it('é aditiva: não apaga nem altera dados', () => {
    expect(migracao).not.toMatch(/\bDELETE\s+FROM\b/i)
    expect(migracao).not.toMatch(/\bDROP\s+TABLE\b/i)
  })
})

describe('script de dados da migração dos cadastros de pós-doutorado', () => {
  it('é transacional e faz backup antes de mexer', () => {
    expect(script).toMatch(/\bBEGIN\b/)
    expect(script).toMatch(/\bCOMMIT\b/)
    for (const t of ['_bkp_h43_discentes', '_bkp_h43_orientacoes', '_bkp_h43_coautores']) {
      expect(script).toContain(t)
    }
    expect(script.indexOf('_bkp_h43_discentes')).toBeLessThan(script.search(/DELETE\s+FROM/i))
  })

  it('não carrega dados pessoais nos pesquisadores', () => {
    const insercao = script.match(/INSERT INTO public\.pesquisadores[\s\S]*?;/i)?.[0] ?? ''
    expect(insercao.toLowerCase()).not.toContain('cpf')
  })
})

/**
 * Dados pessoais fora das tabelas abertas (D-49, H-38).
 *
 * CPF, e-mail e SIAPE do docente ficam em `docentes_dados_pessoais`; o CPF do discente fica em
 * `discentes_dados_pessoais`. A RLS decide quem lê: a gestão lê tudo, o docente lê o seu e o
 * orientador lê o CPF dos discentes que orienta. Quem não lê recebe campo vazio, sem erro.
 *
 * Os serviços de docentes e discentes juntam esses dados na leitura e os separam na escrita, para
 * as telas continuarem a usar `docente.cpf`, `docente.email`, `docente.siape` e `discente.cpf`.
 */
import { supabase } from '@/lib/supabase/client'

export type DadosPessoaisDocente = { cpf: string; email: string; siape: string }
export type DadosPessoaisDiscente = { cpf: string }

type Valores = Record<string, string | null>

export const CAMPOS_PESSOAIS_DOCENTE = ['cpf', 'email', 'siape'] as const
export const CAMPOS_PESSOAIS_DISCENTE = ['cpf'] as const

const textoOuVazio = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

/** Valor pronto para gravar: vazio vira null; CPF e SIAPE ficam só com dígitos. */
function normalizar(campo: string, valor: unknown): string | null {
  const texto = textoOuVazio(valor)
  const limpo = campo === 'cpf' || campo === 'siape' ? texto.replace(/\D/g, '') : texto
  return limpo === '' ? null : limpo
}

/**
 * Nomes dos campos pessoais que mudaram entre `antes` e `depois`, para o log de auditoria: o log
 * guarda só QUAIS campos mudaram, nunca os valores (D-49). Sem `antes` (cadastro novo), devolve os
 * campos preenchidos.
 */
export function camposPessoaisAlterados(
  antes: Record<string, any> | null | undefined,
  depois: Record<string, any>,
  campos: readonly string[] = CAMPOS_PESSOAIS_DOCENTE,
): string[] {
  return campos.filter(
    (campo) => normalizar(campo, antes?.[campo]) !== normalizar(campo, depois[campo]),
  )
}

/**
 * Separa do item os campos pessoais. `base` segue para a tabela aberta; `pessoal` (ou null, se o
 * item não trouxe nenhum desses campos) vai para a tabela de dados pessoais.
 */
export function separarDadosPessoais<T extends Record<string, any>>(
  item: T,
  campos: readonly string[],
): { base: Partial<T>; pessoal: Valores | null } {
  const base: Record<string, any> = { ...item }
  let pessoal: Valores | null = null
  for (const campo of campos) {
    if (campo in base) {
      pessoal ??= {}
      pessoal[campo] = normalizar(campo, base[campo])
      delete base[campo]
    }
  }
  return { base: base as Partial<T>, pessoal }
}

/** Erro ao gravar dados pessoais, com mensagem própria para a tela mostrar. */
export class ErroDadosPessoais extends Error {
  code?: string
  constructor(mensagem: string, code?: string) {
    super(mensagem)
    this.name = 'ErroDadosPessoais'
    this.code = code
  }
}

function traduzirErro(error: { message?: string; code?: string }): ErroDadosPessoais {
  let mensagem = error.message || 'Não foi possível salvar os dados pessoais.'
  if (error.code === '23505') mensagem = 'Já existe um cadastro com este CPF.'
  else if (error.code === '42501') {
    mensagem = 'Você não tem permissão para alterar os dados pessoais deste cadastro.'
  }
  return new ErroDadosPessoais(mensagem, error.code)
}

/**
 * Grava os valores na linha da pessoa: atualiza e, se não houver linha, cria. Não usa upsert nem
 * pede retorno na criação: o docente que cadastra o CPF de um discente ainda sem orientador pode
 * inserir, mas não enxerga a linha depois (D-49), e um retorno falharia na RLS.
 * Valor vazio numa linha que não existe não cria nada.
 */
async function gravarLinha(
  client: any,
  tabela: string,
  colunaId: string,
  id: number | string,
  valores: Valores,
): Promise<void> {
  const { data: atualizadas, error } = await client
    .from(tabela)
    .update({ ...valores, atualizado_em: new Date().toISOString() })
    .eq(colunaId, id)
    .select(colunaId)
  if (error) throw traduzirErro(error)
  if (atualizadas && atualizadas.length > 0) return
  if (Object.values(valores).every((v) => v === null)) return
  const { error: erroInsert } = await client.from(tabela).insert({ [colunaId]: id, ...valores })
  if (erroInsert) throw traduzirErro(erroInsert)
}

export function gravarDadosDocente(
  docenteId: number | string,
  valores: Valores,
  client: any = supabase,
) {
  return gravarLinha(client, 'docentes_dados_pessoais', 'docente_id', docenteId, valores)
}

export function gravarDadosDiscente(
  discenteId: number | string,
  valores: Valores,
  client: any = supabase,
) {
  return gravarLinha(client, 'discentes_dados_pessoais', 'discente_id', discenteId, valores)
}

/** Dados pessoais dos docentes que o usuário pode ler, por id do docente. */
export async function lerDadosDocentes(
  ids?: Array<number | string>,
  client: any = supabase,
): Promise<Map<number, DadosPessoaisDocente>> {
  let consulta = client.from('docentes_dados_pessoais').select('docente_id, cpf, email, siape')
  if (ids) consulta = consulta.in('docente_id', ids)
  const { data, error } = await consulta
  if (error) throw error
  const mapa = new Map<number, DadosPessoaisDocente>()
  for (const l of (data ?? []) as any[]) {
    mapa.set(Number(l.docente_id), {
      cpf: textoOuVazio(l.cpf),
      email: textoOuVazio(l.email),
      siape: textoOuVazio(l.siape),
    })
  }
  return mapa
}

/** CPF dos discentes que o usuário pode ler (gestão: todos; orientador: os seus), por id. */
export async function lerDadosDiscentes(
  ids?: Array<number | string>,
  client: any = supabase,
): Promise<Map<number, DadosPessoaisDiscente>> {
  let consulta = client.from('discentes_dados_pessoais').select('discente_id, cpf')
  if (ids) consulta = consulta.in('discente_id', ids)
  const { data, error } = await consulta
  if (error) throw error
  const mapa = new Map<number, DadosPessoaisDiscente>()
  for (const l of (data ?? []) as any[]) {
    mapa.set(Number(l.discente_id), { cpf: textoOuVazio(l.cpf) })
  }
  return mapa
}

/**
 * Sobrepõe os campos pessoais do docente. Substitui sempre, mesmo com as colunas antigas ainda
 * presentes na linha: quem não lê o dado recebe vazio, não o valor antigo da tabela aberta.
 */
export function mesclarDocente<T extends { id: number | string }>(
  docente: T,
  dados: DadosPessoaisDocente | undefined,
): T & DadosPessoaisDocente {
  return {
    ...docente,
    cpf: dados?.cpf ?? '',
    email: dados?.email ?? '',
    siape: dados?.siape ?? '',
  }
}

export function mesclarDiscente<T extends { id: number | string }>(
  discente: T,
  dados: DadosPessoaisDiscente | undefined,
): T & DadosPessoaisDiscente {
  return { ...discente, cpf: dados?.cpf ?? '' }
}

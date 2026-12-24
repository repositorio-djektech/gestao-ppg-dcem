import { createCrudService } from '@/services/crud'
import { supabase } from '@/lib/supabase/client'
import type { ProjetoPesquisa } from '@/types/database'
import { diferencaDeLinhas, type VinculoProjetoLinha } from '@/lib/projetos/linhas'

export const projetosPesquisaService = createCrudService<ProjetoPesquisa>({
  table: 'projetos_pesquisa',
  orderBy: 'titulo',
  ascending: true,
})

export interface ParticipacaoProjeto {
  projeto_id: number
  docente_id: number
}

/**
 * Todas as participações de docentes em projetos. A leitura é aberta a qualquer usuário logado; o
 * filtro de quem vê o quê é de interface (D-27, P-20). Usada nos campos "Projeto vinculado" (H-34).
 */
export async function listarParticipacoesProjetos(): Promise<ParticipacaoProjeto[]> {
  const { data, error } = await supabase
    .from('projetos_participantes')
    .select('projeto_id, docente_id')
  if (error) throw error
  return (data ?? []) as ParticipacaoProjeto[]
}

/** Todos os vínculos projeto–linha (H-39). Leitura aberta; a visão do docente é filtro de tela. */
export async function listarLinhasDosProjetos(): Promise<VinculoProjetoLinha[]> {
  const { data, error } = await supabase.from('projetos_linhas').select('projeto_id, linha_id')
  if (error) throw error
  return (data ?? []) as VinculoProjetoLinha[]
}

/**
 * Deixa o projeto com exatamente as linhas informadas (H-39). Só insere e remove a diferença, para
 * não apagar e recriar vínculos que não mudaram. Erro é lançado: a tela mostra a falha em vez de
 * parecer que gravou.
 */
export async function sincronizarLinhasDoProjeto(
  projetoId: number | string,
  linhasIds: Array<number | string>,
): Promise<void> {
  const pid = Number(projetoId)
  const { data, error } = await supabase
    .from('projetos_linhas')
    .select('linha_id')
    .eq('projeto_id', pid)
  if (error) throw error
  const { inserir, remover } = diferencaDeLinhas(
    (data ?? []).map((r: { linha_id: number }) => r.linha_id),
    linhasIds,
  )
  if (remover.length > 0) {
    const { error: delError } = await supabase
      .from('projetos_linhas')
      .delete()
      .eq('projeto_id', pid)
      .in('linha_id', remover)
    if (delError) throw delError
  }
  if (inserir.length > 0) {
    const { error: insError } = await supabase
      .from('projetos_linhas')
      .insert(inserir.map((linha_id) => ({ projeto_id: pid, linha_id })))
    if (insError) throw insError
  }
}

export interface VinculoProjetoPesquisador {
  projeto_id: number
  pesquisador_id: number
}

/** Todos os vínculos projeto–pesquisador (H-44, D-57). Leitura aberta a quem está logado. */
export async function listarPesquisadoresDosProjetos(): Promise<VinculoProjetoPesquisador[]> {
  const { data, error } = await supabase
    .from('projetos_pesquisadores')
    .select('projeto_id, pesquisador_id')
  if (error) throw error
  return (data ?? []) as VinculoProjetoPesquisador[]
}

/** Deixa o projeto com exatamente os pesquisadores informados: insere e remove só a diferença. */
export async function sincronizarPesquisadoresDoProjeto(
  projetoId: number | string,
  pesquisadoresIds: Array<number | string>,
): Promise<void> {
  const pid = Number(projetoId)
  const { data, error } = await supabase
    .from('projetos_pesquisadores')
    .select('pesquisador_id')
    .eq('projeto_id', pid)
  if (error) throw error
  const { inserir, remover } = diferencaDeLinhas(
    (data ?? []).map((r: { pesquisador_id: number }) => r.pesquisador_id),
    pesquisadoresIds,
  )
  if (remover.length > 0) {
    const { error: delError } = await supabase
      .from('projetos_pesquisadores')
      .delete()
      .eq('projeto_id', pid)
      .in('pesquisador_id', remover)
    if (delError) throw delError
  }
  if (inserir.length > 0) {
    const { error: insError } = await supabase
      .from('projetos_pesquisadores')
      .insert(inserir.map((pesquisador_id) => ({ projeto_id: pid, pesquisador_id })))
    if (insError) throw insError
  }
}

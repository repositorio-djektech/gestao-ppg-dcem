import { createCrudService } from '@/services/crud'
import { supabase } from '@/lib/supabase/client'
import type { ProjetoPesquisa } from '@/types/database'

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

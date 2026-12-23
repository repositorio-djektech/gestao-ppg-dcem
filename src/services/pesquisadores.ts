import { createCrudService } from '@/services/crud'
import type { Pesquisador } from '@/types/database'

/** Pesquisadores (pós-doutorado, D-55): tabela própria, sem CPF e fora de Discentes. */
export const pesquisadoresService = createCrudService<Pesquisador>({
  table: 'pesquisadores',
  orderBy: 'nome',
  ascending: true,
})

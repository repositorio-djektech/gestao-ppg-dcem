/**
 * Coautoria com o programa (Publicações). D-55: o pesquisador (pós-doutorado) pode ser registrado
 * como coautor, mas NÃO é discente nem egresso: não conta no NP, no ATD nem no DPTDE1. Só
 * orientando e egresso confirmam a coautoria válida; "sem coautoria" é sobre eles.
 */
import type { PublicacaoCoautorPrograma } from '@/types/database'

type Coautor = Pick<PublicacaoCoautorPrograma, 'tipo'>

export interface CoautoresSeparados<T extends Coautor> {
  /** Orientandos e egressos: valem para a coautoria do programa. */
  doPrograma: T[]
  /** Pesquisadores: registrados, mas fora dos cálculos. */
  pesquisadores: T[]
  semCoautoria: boolean
}

export function separarCoautores<T extends Coautor>(lista: T[]): CoautoresSeparados<T> {
  return {
    doPrograma: lista.filter((c) => c.tipo === 'orientando' || c.tipo === 'egresso'),
    pesquisadores: lista.filter((c) => c.tipo === 'pesquisador'),
    semCoautoria: lista.some((c) => c.tipo === 'sem_coautoria'),
  }
}

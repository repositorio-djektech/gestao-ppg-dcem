import { createCrudService } from '@/services/crud'
import type { Orientacao } from '@/types/database'
import { calcularStatusEfetivoOrientacao } from '@/lib/orientacoes/status'
import { supabase } from '@/lib/supabase/client'
import { ErroDeValidacao } from '@/lib/erros'
import { flagDoPapel, validarPapelOrientacao, type PapelOrientacao } from '@/lib/orientacoes/papel'
import { ehTipoPosDoutorado } from '@/lib/orientacoes/tipos'

const baseOrientacoesService = createCrudService<Orientacao>({
  table: 'orientacoes',
  orderBy: 'inicio',
  ascending: false,
})

function anexarStatusEfetivo(ori: Orientacao): Orientacao {
  if (!ori) return ori
  const statusEfetivo = calcularStatusEfetivoOrientacao(ori)
  return {
    ...ori,
    status_efetivo: statusEfetivo,
    cancelado: ori.cancelado === true || ori.status === 'cancelado',
  }
}

/**
 * `status_efetivo` é derivado só no front (anexarStatusEfetivo) e não existe como coluna em
 * `orientacoes`. O PostgREST rejeita colunas desconhecidas (PGRST204), então ele nunca pode ir
 * no corpo de um INSERT/UPDATE. O `status` real é derivado pelo trigger trg_orientacoes_derivar_status.
 */
export function removerCamposDerivados<T extends Partial<Orientacao>>(item: T): T {
  const { status_efetivo: _derivado, ...resto } = item
  return resto as T
}

export const orientacoesService = {
  ...baseOrientacoesService,
  async create(item: Partial<Orientacao>): Promise<Orientacao> {
    return baseOrientacoesService.create(removerCamposDerivados(item))
  },
  async update(id: number | string, item: Partial<Orientacao>): Promise<Orientacao> {
    return baseOrientacoesService.update(id, removerCamposDerivados(item))
  },
  async list(): Promise<Orientacao[]> {
    const list = await baseOrientacoesService.list()
    return list.map(anexarStatusEfetivo)
  },
  async getById(id: number | string): Promise<Orientacao | null> {
    const item = await baseOrientacoesService.getById(id)
    return item ? anexarStatusEfetivo(item) : null
  },
}

/** Campos de tela que não são colunas: o papel escolhido e o papel que o registro tinha ao abrir. */
export const CAMPOS_PAPEL_DE_TELA = ['papel_orientacao', 'papel_inicial'] as const

type PayloadComPapel = Partial<Orientacao> & {
  papel_orientacao?: PapelOrientacao
  papel_inicial?: PapelOrientacao | null
}

/**
 * D-52. Confere o papel (orientador/coorientador) contra o cadastro do discente e as orientações
 * dele, e devolve o payload SEM os campos de tela (não existem no banco). Lança `ErroDeValidacao`
 * com o motivo quando o papel não é permitido. Sem `papel_orientacao` no payload (gravação que não
 * passa pelo formulário), não valida nada.
 */
export async function validarPapelAntesDeSalvar(
  item: PayloadComPapel,
  orientacaoId: number | string | null,
  nomeDoOrientador?: (docenteId: number) => string | undefined,
): Promise<Partial<Orientacao>> {
  const { papel_orientacao: papel, papel_inicial: papelInicial, ...resto } = item
  if (!papel) return resto

  // D-55: pós-doutorado liga a um pesquisador (nunca a um discente); os outros tipos, só a discente
  if (ehTipoPosDoutorado(resto.tipo)) {
    if (!resto.pesquisador_id) {
      throw new ErroDeValidacao(
        'Escolha o pesquisador supervisionado nesta orientação de pós-doutorado.',
      )
    }
    const resultado = validarPapelOrientacao({
      papel,
      papelInicial,
      docenteId: resto.docente_id,
      tipo: resto.tipo,
      orientadorDoDiscenteId: null,
      outras: [],
    })
    if (resultado.ok === false) throw new ErroDeValidacao(resultado.mensagem)
    return { ...resto, discente_id: null, flag_orientador_principal: flagDoPapel(papel) }
  }
  if (papel === 'supervisor') {
    throw new ErroDeValidacao('O papel Supervisor vale só para orientações do tipo Pós-Doutorado.')
  }
  resto.pesquisador_id = null

  if (resto.discente_id) {
    const [discente, outras] = await Promise.all([
      supabase
        .from('discentes')
        .select('docente_orientador_id')
        .eq('id', resto.discente_id)
        .maybeSingle(),
      supabase
        .from('orientacoes')
        .select('id, docente_id, tipo, flag_orientador_principal, cancelado, status')
        .eq('discente_id', resto.discente_id),
    ])
    if (discente.error) throw discente.error
    if (outras.error) throw outras.error
    const resultado = validarPapelOrientacao({
      papel,
      papelInicial,
      docenteId: resto.docente_id,
      tipo: resto.tipo,
      orientadorDoDiscenteId: discente.data?.docente_orientador_id,
      orientacaoId: orientacaoId === null ? null : Number(orientacaoId),
      outras: (outras.data ?? []) as any[],
      nomeDoOrientador,
    })
    if (resultado.ok === false) throw new ErroDeValidacao(resultado.mensagem)
  }
  // Grava a flag só quando o papel é novo ou mudou; registro antigo editado sem mexer no papel
  // mantém a flag como está (sem mudança silenciosa em indicadores, D-52)
  if (!papelInicial || papelInicial !== papel) {
    return { ...resto, flag_orientador_principal: flagDoPapel(papel) }
  }
  return resto
}

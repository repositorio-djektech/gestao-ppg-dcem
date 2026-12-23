import { ehCoorientacao } from '@/lib/orientacoes/principal'
import { normalizarCurso } from '@/lib/filtros/segmentos'
import { ehTipoPosDoutorado } from '@/lib/orientacoes/tipos'

/**
 * Papel do docente na orientação (D-52): orientador (principal) ou coorientador. Grava
 * `orientacoes.flag_orientador_principal` (`true` = orientador; `false` = coorientador).
 *
 * O papel que aparece num registro já gravado vem da regra que os indicadores usam
 * (`ehCoorientacao`, D-19), não só da flag: orientação lançada à mão tem flag `false` por padrão e
 * conta como orientação principal quando o discente não tem outro orientador. Assim a tela mostra o
 * que o sistema de fato conta, e o significado do registro não muda sem ninguém perceber.
 */
export type PapelOrientacao = 'orientador' | 'coorientador' | 'supervisor'

export const OPCOES_PAPEL_ORIENTACAO: Array<{
  value: PapelOrientacao
  label: string
}> = [
  { value: 'orientador', label: 'Orientador (principal)' },
  { value: 'coorientador', label: 'Coorientador' },
]

export const ROTULO_PAPEL: Record<PapelOrientacao, string> = {
  orientador: 'Orientador',
  coorientador: 'Coorientador',
  supervisor: 'Supervisor',
}

/**
 * D-55: o pós-doutorado tem um único papel, Supervisor, e os outros tipos nunca o oferecem. A
 * orientação de pós-doutorado liga a um pesquisador (não a um discente).
 */
export const OPCOES_PAPEL_SUPERVISOR: Array<{ value: PapelOrientacao; label: string }> = [
  { value: 'supervisor', label: 'Supervisor' },
]

/** Opções do campo Papel para o tipo escolhido. */
export function opcoesDePapel(tipo: unknown): Array<{ value: PapelOrientacao; label: string }> {
  return ehTipoPosDoutorado(tipo) ? OPCOES_PAPEL_SUPERVISOR : OPCOES_PAPEL_ORIENTACAO
}

/**
 * Papel do formulário depois de mudar o tipo: pós-doutorado fixa Supervisor; ao sair dele, volta a
 * Orientador; nos demais casos mantém o que estava escolhido.
 */
export function papelAoMudarTipo(
  tipo: unknown,
  papelAtual: PapelOrientacao | '' | null | undefined,
): PapelOrientacao {
  if (ehTipoPosDoutorado(tipo)) return 'supervisor'
  if (!papelAtual || papelAtual === 'supervisor') return 'orientador'
  return papelAtual
}

type OrientacaoParaPapel = {
  tipo?: string | null
  docente_id?: number | null
  discente_id?: number | null
  flag_orientador_principal?: boolean
}
type DiscenteParaPapel = { id: number; docente_orientador_id?: number | null }

export function papelDaOrientacao(
  orientacao: OrientacaoParaPapel,
  discentes: DiscenteParaPapel[] | undefined,
): PapelOrientacao {
  if (ehTipoPosDoutorado(orientacao.tipo)) return 'supervisor'
  return ehCoorientacao(orientacao, discentes) ? 'coorientador' : 'orientador'
}

/** Valor da flag que o papel escolhido grava. */
export function flagDoPapel(papel: PapelOrientacao): boolean {
  // Orientador e supervisor são o responsável principal; só a coorientação grava `false` (D-52, D-55)
  return papel !== 'coorientador'
}

export interface OrientacaoDoMesmoDiscente {
  id: number
  docente_id: number | null
  tipo?: string | null
  flag_orientador_principal?: boolean | null
  cancelado?: boolean | null
  status?: string | null
}

export interface EntradaValidacaoPapel {
  papel: PapelOrientacao
  /** Papel que o registro tinha ao abrir a edição; sem valor numa orientação nova. */
  papelInicial?: PapelOrientacao | null
  docenteId: number | null | undefined
  tipo?: string | null
  /** Orientador principal registrado no cadastro do discente. */
  orientadorDoDiscenteId: number | null | undefined
  orientacaoId?: number | null
  /** Outras orientações do mesmo discente (a que está sendo editada pode vir na lista). */
  outras: OrientacaoDoMesmoDiscente[]
  nomeDoOrientador?: (docenteId: number) => string | undefined
}

export type ResultadoValidacaoPapel = { ok: true } | { ok: false; mensagem: string }

function encerrada(o: OrientacaoDoMesmoDiscente): boolean {
  return o.cancelado === true || o.status === 'cancelado'
}

/**
 * D-52. Regras do papel:
 * - **Orientador** é bloqueado quando o discente já tem OUTRO orientador principal: o cadastro do
 *   discente aponta outro docente, ou outro docente tem orientação principal em andamento do mesmo
 *   nível (mestrado, doutorado…) com ele. A troca do principal é da coordenação, na tela Discentes (D-23).
 * - **Coorientador** exige que o discente tenha um orientador principal registrado em Discentes, de
 *   outro docente: sem ele a orientação continuaria contando como principal nos indicadores (D-19).
 * Editar sem mudar o papel não é revalidado: o registro antigo segue como está.
 */
export function validarPapelOrientacao(e: EntradaValidacaoPapel): ResultadoValidacaoPapel {
  // D-55: Supervisor é só do pós-doutorado, e o pós-doutorado só tem esse papel
  const posDoutorado = ehTipoPosDoutorado(e.tipo)
  if (e.papel === 'supervisor' && !posDoutorado) {
    return {
      ok: false,
      mensagem: 'O papel Supervisor vale só para orientações do tipo Pós-Doutorado.',
    }
  }
  if (posDoutorado && e.papel !== 'supervisor') {
    return { ok: false, mensagem: 'Em pós-doutorado o papel do docente é Supervisor.' }
  }
  if (posDoutorado) return { ok: true }
  if (e.papelInicial && e.papelInicial === e.papel) return { ok: true }
  const eu = Number(e.docenteId)
  const principalCadastro = Number(e.orientadorDoDiscenteId)
  const temPrincipalNoCadastro = Number.isFinite(principalCadastro) && principalCadastro > 0

  if (e.papel === 'coorientador') {
    if (!temPrincipalNoCadastro) {
      return {
        ok: false,
        mensagem:
          'Este discente ainda não tem orientador principal registrado. A coordenação precisa definir o orientador na tela Discentes antes de registrar uma coorientação.',
      }
    }
    if (principalCadastro === eu) {
      return {
        ok: false,
        mensagem:
          'Este docente é o orientador principal do discente. Escolha o papel Orientador ou outro docente.',
      }
    }
    return { ok: true }
  }

  // papel === 'orientador'
  if (temPrincipalNoCadastro && principalCadastro !== eu) {
    const nome = e.nomeDoOrientador?.(principalCadastro)
    return {
      ok: false,
      mensagem: `Este discente já tem orientador principal${nome ? ` (${nome})` : ''}. Para trocar o orientador principal, use a tela Discentes; aqui o docente entra como coorientador.`,
    }
  }
  const nivel = normalizarCurso(e.tipo)
  const outroPrincipal = e.outras.find(
    (o) =>
      Number(o.id) !== Number(e.orientacaoId ?? -1) &&
      Number(o.docente_id) !== eu &&
      o.flag_orientador_principal === true &&
      !encerrada(o) &&
      (nivel === null || normalizarCurso(o.tipo) === nivel),
  )
  if (outroPrincipal) {
    const nome = e.nomeDoOrientador?.(Number(outroPrincipal.docente_id))
    return {
      ok: false,
      mensagem: `Este discente já tem orientação principal neste nível${nome ? ` com ${nome}` : ''}. Para trocar o orientador principal, use a tela Discentes; aqui o docente entra como coorientador.`,
    }
  }
  return { ok: true }
}

/**
 * Fechamento anual do login dos docentes (D-47).
 *
 * O banco guarda até quando o login dos docentes está liberado (`docentes_liberados_ate`, hoje
 * 31/12 23:59:59 de Brasília). Estas funções puras só interpretam o estado que a função
 * `login_docentes_status` devolve; quem decide o instante é sempre o servidor.
 */

/** Dias antes do fechamento em que o docente começa a ver o aviso. */
export const DIAS_AVISO_FECHAMENTO = 7

export const MENSAGEM_FECHAMENTO_DOCENTES =
  'O acesso dos docentes está fechado para a avaliação. Aguarde a liberação da coordenação.'

export interface StatusLoginDocentes {
  /** O login dos docentes está liberado agora? */
  liberado: boolean
  /** Instante em que o login fecha (ou fechou). Null se o servidor não informou. */
  liberaAte: Date | null
  /** Hora do servidor na leitura. */
  agora: Date
}

const MS_DIA = 24 * 60 * 60 * 1000

function dataValida(valor: unknown): Date | null {
  if (valor === null || valor === undefined || valor === '') return null
  const d = new Date(valor as string)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Lê o JSON de `login_docentes_status`. Resposta ausente ou estranha conta como liberado: um erro
 * de leitura nunca fecha o sistema.
 */
export function statusDeResposta(
  bruto: unknown,
  relogioLocal: Date = new Date(),
): StatusLoginDocentes {
  const o = typeof bruto === 'object' && bruto !== null ? (bruto as Record<string, unknown>) : {}
  return {
    liberado: o.liberado !== false,
    liberaAte: dataValida(o.libera_ate),
    agora: dataValida(o.agora) ?? relogioLocal,
  }
}

/** Docente fechado: o instante limite já chegou (no próprio segundo, 23:59:59, já fecha). */
export function docentesFechados(liberaAte: Date | null, agora: Date): boolean {
  return liberaAte !== null && agora.getTime() >= liberaAte.getTime()
}

/** Milissegundos até o fechamento; 0 se já fechou; null se não há prazo. */
export function msAteFechar(liberaAte: Date | null, agora: Date): number | null {
  if (liberaAte === null) return null
  return Math.max(0, liberaAte.getTime() - agora.getTime())
}

/** Dias (arredondados para cima) até o fechamento; null se não há prazo ou já fechou. */
export function diasParaFechar(liberaAte: Date | null, agora: Date): number | null {
  const ms = msAteFechar(liberaAte, agora)
  if (ms === null || ms === 0) return null
  return Math.ceil(ms / MS_DIA)
}

/** O docente deve ver o aviso de fechamento (faltam no máximo 7 dias e ainda está aberto)? */
export function deveAvisarFechamento(
  liberaAte: Date | null,
  agora: Date,
  dias: number = DIAS_AVISO_FECHAMENTO,
): boolean {
  const restam = diasParaFechar(liberaAte, agora)
  return restam !== null && restam <= dias
}

/** "31/12/2026 às 23:59:59", sempre no horário de Brasília. */
export function rotuloFechamento(liberaAte: Date | null): string | null {
  if (liberaAte === null) return null
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(liberaAte)
  const p = (tipo: string) => partes.find((x) => x.type === tipo)?.value ?? ''
  return `${p('day')}/${p('month')}/${p('year')} às ${p('hour')}:${p('minute')}:${p('second')}`
}

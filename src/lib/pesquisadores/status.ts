/**
 * Status do pesquisador (D-55). Mesma regra do discente (D-26/D-29), com "Concluído" no lugar de
 * "Titulado": Desligado é manual e prevalece; sem conclusão (mês e ano) ou mês futuro = Em andamento;
 * a partir do mês da conclusão = Concluído. Calculado na leitura, porque um mês futuro vira passado.
 */
import { mesAnoAtingido, normalizarMesAno } from '@/lib/datas/mes-ano'

export const STATUS_PESQUISADOR = ['em_andamento', 'concluido', 'desligado'] as const
export type StatusPesquisador = (typeof STATUS_PESQUISADOR)[number]

const ROTULOS: Record<StatusPesquisador, string> = {
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  desligado: 'Desligado',
}

export function rotuloStatusPesquisador(status: StatusPesquisador): string {
  return ROTULOS[status] ?? String(status)
}

type EntradaStatus = { status?: string | null; ano_conclusao?: string | null }

export function statusEfetivoPesquisador(
  pesquisador: EntradaStatus,
  hoje: Date = new Date(),
): StatusPesquisador {
  if (
    String(pesquisador.status ?? '')
      .trim()
      .toLowerCase() === 'desligado'
  ) {
    return 'desligado'
  }
  const conclusao = normalizarMesAno(pesquisador.ano_conclusao)
  return conclusao !== null && mesAnoAtingido(conclusao, hoje) ? 'concluido' : 'em_andamento'
}

/** Formulário: ao mudar a conclusão, o status acompanha (exceto Desligado, que é manual). */
export function aplicarConclusaoNoFormPesquisador<F extends Record<string, any>>(
  form: F,
  novaConclusao: string,
  hoje: Date = new Date(),
): F {
  const conclusao = normalizarMesAno(novaConclusao) ?? ''
  const status = statusEfetivoPesquisador({ status: form.status, ano_conclusao: conclusao }, hoje)
  return { ...form, ano_conclusao: conclusao, status }
}

/** Antes de gravar: a conclusão fica em AAAA-MM e o status gravado é o efetivo. */
export function prepararPesquisadorParaGravar<F extends Record<string, any>>(
  form: F,
  hoje: Date = new Date(),
): Omit<F, 'ano_conclusao' | 'status'> & { ano_conclusao: string; status: StatusPesquisador } {
  const conclusao = normalizarMesAno(form.ano_conclusao) ?? ''
  const status = statusEfetivoPesquisador({ status: form.status, ano_conclusao: conclusao }, hoje)
  return { ...form, ano_conclusao: conclusao, status }
}

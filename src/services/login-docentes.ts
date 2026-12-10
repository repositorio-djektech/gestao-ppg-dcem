/**
 * Fechamento anual do login dos docentes (D-47).
 * Leitura: qualquer um, até sem login (a tela de login mostra o aviso). Liberar: suporte e
 * coordenador (a função `liberar_login_docentes` do banco também exige).
 */
import { supabase } from '@/lib/supabase/client'
import type { Role } from '@/types/database'
import { podeAlterarLoginDocentes } from '@/services/permissoes'
import { registrarLog } from '@/services/logs'
import { statusDeResposta, type StatusLoginDocentes } from '@/lib/login-docentes/fechamento'

type Cliente = typeof supabase

export type ResultadoLiberarLogin =
  | { ok: true; status: StatusLoginDocentes }
  | { ok: false; motivo: 'sem_permissao' }
  | { ok: false; motivo: 'erro'; mensagem: string }

/** Estado atual do login dos docentes (liberado, até quando, hora do servidor). */
export async function obterStatusLoginDocentes(
  client: Cliente = supabase,
): Promise<StatusLoginDocentes> {
  const { data, error } = await (client as any).rpc('login_docentes_status')
  if (error) throw new Error(error.message || 'Erro ao ler o estado do login dos docentes.')
  return statusDeResposta(data)
}

/** Reabre o login dos docentes até o próximo 31/12 às 23:59:59. */
export async function liberarLoginDocentes(
  params: { role: Role | null | undefined },
  client: Cliente = supabase,
): Promise<ResultadoLiberarLogin> {
  if (!podeAlterarLoginDocentes(params.role)) return { ok: false, motivo: 'sem_permissao' }
  const { data, error } = await (client as any).rpc('liberar_login_docentes')
  if (error) {
    const semPermissao = error.code === '42501'
    return semPermissao
      ? { ok: false, motivo: 'sem_permissao' }
      : {
          ok: false,
          motivo: 'erro',
          mensagem: error.message || 'Erro ao liberar o login dos docentes.',
        }
  }
  const status = statusDeResposta(data)
  void registrarLog({
    acao: 'editar',
    entidade: 'login_docentes',
    detalhes: { liberado_ate: status.liberaAte?.toISOString() ?? null },
  })
  return { ok: true, status }
}

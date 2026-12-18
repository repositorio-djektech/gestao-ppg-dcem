/**
 * "Esqueceu a senha?" com senha provisória (H-37, D-48).
 * A senha provisória volta uma única vez de `gerarSenhaProvisoria`: quem chama mostra e descarta;
 * nunca guardar em cache, log ou auditoria.
 */
import { supabase } from '@/lib/supabase/client'
import { registrarLog } from '@/services/logs'

export const EVENTO_PEDIDOS_SENHA = 'ppg:pedidos-senha-mudaram'

const ERRO_PEDIDO = 'Não foi possível enviar o pedido. Tente novamente em instantes.'
const ERRO_TROCA = 'Não foi possível trocar a senha. Confira a senha atual e tente novamente.'
const ERRO_GERAR = 'Não foi possível gerar a senha provisória. Tente novamente.'

export type StatusPedidoSenha = 'aberto' | 'atendido' | 'dispensado'

export interface PedidoSenha {
  id: string
  user_id: string
  status: StatusPedidoSenha
  created_at: string
  encerrado_em: string | null
  profile: {
    user_id: string
    name: string
    email: string
    role: string
    docente_id: number | null
  } | null
}

/** Avisa o contador do menu e a lista de que os pedidos mudaram. */
export function avisarPedidosSenhaMudaram(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_PEDIDOS_SENHA))
}

/**
 * Pede uma senha nova (tela pública). A resposta é a mesma exista a conta ou não: o sucesso
 * aqui NÃO diz que a conta existe. `identificador` é o e-mail ou o CPF digitado.
 */
export async function solicitarResetSenha(identificador: string): Promise<void> {
  const { error } = await (supabase.rpc as any)('solicitar_reset_senha', {
    p_identificador: identificador.trim(),
  })
  if (error) throw new Error(ERRO_PEDIDO)
}

/** Só a contagem de pedidos abertos (a RLS libera a leitura só a suporte e coordenador). */
export async function contarPedidosSenhaAbertos(): Promise<number> {
  const { count, error } = await (supabase as any)
    .from('pedidos_reset_senha')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'aberto')
  if (error) return 0
  return count ?? 0
}

// A tabela tem duas chaves para profiles (user_id e encerrado_por, as duas para profiles.user_id):
// a dica precisa ser o nome da constraint, senão o PostgREST responde 300 (relação ambígua).
export async function listarPedidosSenha(): Promise<PedidoSenha[]> {
  const { data, error } = await (supabase as any)
    .from('pedidos_reset_senha')
    .select(
      'id, user_id, status, created_at, encerrado_em, profile:profiles!pedidos_reset_senha_user_id_fkey(user_id, name, email, role, docente_id)',
    )
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) throw new Error('Não foi possível carregar os pedidos de senha.')
  return (data ?? []) as PedidoSenha[]
}

/** Encerra um pedido sem gerar senha (a pessoa lembrou, ou o pedido não faz sentido). */
export async function dispensarPedidoSenha(id: string): Promise<void> {
  const { error } = await (supabase.rpc as any)('dispensar_pedido_reset_senha', { p_id: id })
  if (error) {
    throw new Error(
      error.code === 'PT404'
        ? 'Pedido não encontrado ou já encerrado.'
        : 'Não foi possível dispensar o pedido.',
    )
  }
  avisarPedidosSenhaMudaram()
}

/** Pede ao servidor uma senha provisória aleatória para a conta. Volta uma única vez. */
export async function gerarSenhaProvisoria(userId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{
    senha?: string
    erro?: string
  }>('definir-senha-provisoria', { body: { userId } })
  if (error) {
    let mensagem = ERRO_GERAR
    try {
      const ctx = (error as { context?: { json?: () => Promise<{ erro?: string }> } }).context
      const corpo = ctx?.json ? await ctx.json() : null
      if (corpo?.erro) mensagem = corpo.erro
    } catch {
      // mantém a mensagem genérica
    }
    throw new Error(mensagem)
  }
  if (!data?.senha) throw new Error(data?.erro || ERRO_GERAR)
  return data.senha
}

/**
 * Troca a senha de quem está logado. Reautentica com a senha atual antes do `updateUser` (o token
 * de sessão sozinho não basta). Mensagem única para os dois erros: não diz qual falhou.
 * Quando a senha atual era a provisória, o banco limpa a marca sozinho ao trocar o hash (gatilho
 * em auth.users), sem depender deste código.
 */
export async function trocarSenha(
  email: string,
  senhaAtual: string,
  novaSenha: string,
): Promise<void> {
  const reautenticou = await supabase.auth.signInWithPassword({
    email,
    password: senhaAtual,
  })
  if (reautenticou.error) throw new Error(ERRO_TROCA)
  const { error } = await supabase.auth.updateUser({ password: novaSenha })
  if (error) throw new Error(ERRO_TROCA)
  void registrarLog({
    acao: 'editar',
    entidade: 'usuarios',
    detalhes: { operacao: 'senha_alterada' },
  })
}

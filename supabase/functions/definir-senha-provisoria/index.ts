/**
 * Define uma senha provisória gerada pelo sistema para um usuário (H-37, D-48).
 *
 * Só suporte e coordenador chamam. As regras (quem pode, para quem) moram no banco:
 *   autorizar_senha_provisoria -> troca a senha (Auth Admin API) -> marcar_senha_provisoria
 * A senha volta uma única vez na resposta e nunca é gravada nem registrada em log.
 * A service_role fica só aqui, no servidor.
 */
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { gerarSenhaProvisoria } from './senha.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const ERRO_GENERICO = 'Não foi possível concluir. Tente novamente.'

function responder(corpo: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

/** Código do Postgres vindo das funções de regra -> status HTTP. */
function statusDoErroDeRegra(code: string | undefined): number {
  if (code === '42501') return 403
  if (code === 'PT404') return 404
  return 500
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return responder({ erro: 'Método não permitido.' }, 405)

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return responder({ erro: 'Sessão ausente.' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !chave) return responder({ erro: 'Serviço indisponível.' }, 500)
  const admin = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data: sessao, error: erroSessao } = await admin.auth.getUser(token)
  if (erroSessao || !sessao.user) return responder({ erro: 'Sessão inválida.' }, 401)
  const autor = sessao.user.id

  let alvo: unknown
  try {
    alvo = ((await req.json()) as { userId?: unknown }).userId
  } catch {
    return responder({ erro: 'Pedido inválido.' }, 400)
  }
  if (typeof alvo !== 'string' || !UUID.test(alvo)) {
    return responder({ erro: 'Pedido inválido.' }, 400)
  }

  // 1. Regras ANTES de mexer em qualquer coisa.
  const autorizado = await admin.rpc('autorizar_senha_provisoria', {
    p_autor: autor,
    p_alvo: alvo,
  })
  if (autorizado.error) {
    const status = statusDoErroDeRegra(autorizado.error.code)
    return responder({ erro: status === 500 ? ERRO_GENERICO : autorizado.error.message }, status)
  }

  // 2. Troca a senha. Se algo falhar daqui em diante, a senha nova ninguém conhece (não foi devolvida).
  const senha = gerarSenhaProvisoria()
  const troca = await admin.auth.admin.updateUserById(alvo, {
    password: senha,
  })
  if (troca.error) return responder({ erro: ERRO_GENERICO }, 500)

  // 3. Marca a conta (troca obrigatória), encerra sessões, atende o pedido e audita.
  const marcado = await admin.rpc('marcar_senha_provisoria', {
    p_autor: autor,
    p_alvo: alvo,
  })
  if (marcado.error) {
    return responder(
      {
        erro: 'A senha anterior pode ter deixado de funcionar. Gere uma nova senha provisória.',
      },
      500,
    )
  }

  return responder({ senha }, 200)
})

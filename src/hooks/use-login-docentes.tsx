import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  liberarLoginDocentes,
  obterStatusLoginDocentes,
  type ResultadoLiberarLogin,
} from '@/services/login-docentes'
import {
  MENSAGEM_FECHAMENTO_DOCENTES,
  deveAvisarFechamento,
  docentesFechados,
  msAteFechar,
  rotuloFechamento,
} from '@/lib/login-docentes/fechamento'

/**
 * Fechamento anual do login dos docentes (D-47), disponível para as telas.
 *
 * O servidor é quem manda: o estado vem de `login_docentes_status` (com a hora do servidor, para
 * não depender do relógio do computador). Este provider só lê, reavalia no instante do fechamento
 * e derruba a sessão do docente. A trava de verdade está no banco (RLS, Auth Hook, Edge Functions).
 * Sem provider (testes) ou se a leitura falhar, vale "liberado": um erro nunca fecha o sistema.
 */
export interface LoginDocentesContextType {
  /** O login dos docentes está liberado agora? */
  liberado: boolean
  /** Instante em que o login fecha (ou fechou). */
  liberaAte: Date | null
  /** "31/12/2026 às 23:59:59" (Brasília). */
  rotuloFechamento: string | null
  /** O docente deve ver a faixa de aviso (faltam até 7 dias)? */
  avisoFechamento: boolean
  /** Motivo guardado quando o sistema derrubou a sessão do docente; a tela de login mostra. */
  mensagem: string | null
  limparMensagem: () => void
  recarregar: () => Promise<void>
  /** Reabre o login dos docentes (suporte e coordenador). */
  liberar: () => Promise<ResultadoLiberarLogin>
  liberando: boolean
}

const CHAVE_MENSAGEM = 'ppg_login_docentes_mensagem'
const INTERVALO_LEITURA_MS = 60_000
const LIMITE_TIMER_MS = 60 * 60 * 1000

function lerMensagemGuardada(): string | null {
  try {
    return window.sessionStorage.getItem(CHAVE_MENSAGEM)
  } catch {
    return null
  }
}

function valorPadrao(): LoginDocentesContextType {
  return {
    liberado: true,
    liberaAte: null,
    rotuloFechamento: null,
    avisoFechamento: false,
    mensagem: null,
    limparMensagem: () => {},
    recarregar: async () => {},
    liberar: async () => ({ ok: false, motivo: 'sem_permissao' }),
    liberando: false,
  }
}

const LoginDocentesContext = createContext<LoginDocentesContextType>(valorPadrao())

export function useLoginDocentes(): LoginDocentesContextType {
  return useContext(LoginDocentesContext)
}

interface EstadoLido {
  liberado: boolean
  liberaAte: Date | null
  /** servidor − relógio local, na hora da leitura */
  deslocamentoMs: number
}

export function LoginDocentesProvider({ children }: { children: ReactNode }) {
  const { role, signOut, isAvaliador, definirLoginDocentesFechado } = useAuth()
  const [estado, setEstado] = useState<EstadoLido | null>(null)
  const [, setRelogio] = useState(0)
  const [liberando, setLiberando] = useState(false)
  const [mensagem, setMensagem] = useState<string | null>(lerMensagemGuardada)
  const saindo = useRef(false)
  const signOutRef = useRef(signOut)
  signOutRef.current = signOut

  const recarregar = useCallback(async () => {
    try {
      const s = await obterStatusLoginDocentes()
      setEstado({
        liberado: s.liberado,
        liberaAte: s.liberaAte,
        deslocamentoMs: s.agora.getTime() - Date.now(),
      })
    } catch {
      // mantém o último estado conhecido (na primeira leitura, "liberado")
    }
  }, [])

  // Lê ao montar, a cada minuto e ao voltar para a aba
  useEffect(() => {
    void recarregar()
    const id = setInterval(() => void recarregar(), INTERVALO_LEITURA_MS)
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void recarregar()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [recarregar])

  const agoraServidor = new Date(Date.now() + (estado?.deslocamentoMs ?? 0))
  const fechado = estado
    ? !estado.liberado || docentesFechados(estado.liberaAte, agoraServidor)
    : false

  // Reavalia no instante do fechamento, sem esperar a próxima leitura
  useEffect(() => {
    if (!estado || fechado) return
    const ms = msAteFechar(estado.liberaAte, new Date(Date.now() + estado.deslocamentoMs))
    if (ms === null) return
    const id = setTimeout(() => setRelogio((n) => n + 1), Math.min(ms + 25, LIMITE_TIMER_MS))
    return () => clearTimeout(id)
  }, [estado, fechado])

  // O avaliador (D-54) não é derrubado no fechamento: passa a só ler (papel efetivo em use-auth)
  useEffect(() => {
    definirLoginDocentesFechado(fechado)
  }, [fechado, definirLoginDocentesFechado])

  // Docente logado com o login fechado: derruba a sessão e guarda o motivo para a tela de login
  useEffect(() => {
    if (role !== 'docente' || isAvaliador || !fechado || saindo.current) return
    saindo.current = true
    try {
      window.sessionStorage.setItem(CHAVE_MENSAGEM, MENSAGEM_FECHAMENTO_DOCENTES)
    } catch {
      // sem sessionStorage: a faixa da tela de login ainda avisa
    }
    setMensagem(MENSAGEM_FECHAMENTO_DOCENTES)
    void Promise.resolve(signOutRef.current()).finally(() => {
      saindo.current = false
    })
  }, [role, isAvaliador, fechado])

  const limparMensagem = useCallback(() => {
    try {
      window.sessionStorage.removeItem(CHAVE_MENSAGEM)
    } catch {
      // ignora
    }
    setMensagem(null)
  }, [])

  // Depois de uma leitura que mostra o login reaberto, o motivo guardado não vale mais
  useEffect(() => {
    if (estado && !fechado && mensagem) limparMensagem()
  }, [estado, fechado, mensagem, limparMensagem])

  const liberar = useCallback(async (): Promise<ResultadoLiberarLogin> => {
    setLiberando(true)
    try {
      const r = await liberarLoginDocentes({ role })
      if (r.ok) await recarregar()
      return r
    } finally {
      setLiberando(false)
    }
  }, [role, recarregar])

  const liberaAte = estado?.liberaAte ?? null
  const valor = useMemo<LoginDocentesContextType>(
    () => ({
      liberado: !fechado,
      liberaAte,
      rotuloFechamento: rotuloFechamento(liberaAte),
      avisoFechamento: !fechado && deveAvisarFechamento(liberaAte, agoraServidor),
      mensagem,
      limparMensagem,
      recarregar,
      liberar,
      liberando,
    }),
    // agoraServidor muda a cada render; o aviso só precisa reavaliar quando o estado muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fechado, liberaAte, estado, mensagem, limparMensagem, recarregar, liberar, liberando],
  )

  return <LoginDocentesContext.Provider value={valor}>{children}</LoginDocentesContext.Provider>
}

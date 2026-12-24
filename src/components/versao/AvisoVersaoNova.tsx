import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  INTERVALO_VERSAO_MS,
  buscarVersaoPublicada,
  haCampoPreenchido,
  podeRecarregarSozinho,
  recarregar,
} from '@/lib/versao/regras'

/**
 * Compara a versão aberta com a publicada (H-46, D-59). Recarrega sozinho na tela de login (sem
 * nada digitado) e ao mudar de página; parado numa tela, só mostra o aviso com "Atualizar".
 */
export function AvisoVersaoNova({
  versaoAtual = import.meta.env.DEV ? null : __APP_VERSION__,
}: {
  versaoAtual?: string | null
}) {
  const { pathname } = useLocation()
  const tipoNavegacao = useNavigationType()
  const [versaoNova, setVersaoNova] = useState<string | null>(null)
  const paginaAnterior = useRef(pathname)

  const verificar = useCallback(async () => {
    if (!versaoAtual) return
    const publicada = await buscarVersaoPublicada()
    if (publicada) setVersaoNova(publicada === versaoAtual ? null : publicada)
  }, [versaoAtual])

  useEffect(() => {
    void verificar()
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void verificar()
    }
    const intervalo = window.setInterval(verificar, INTERVALO_VERSAO_MS)
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [verificar])

  useEffect(() => {
    if (pathname === '/login') void verificar()
  }, [pathname, verificar])

  useEffect(() => {
    const mudouDePagina = paginaAnterior.current !== pathname
    paginaAnterior.current = pathname
    if (!versaoNova || !podeRecarregarSozinho(versaoNova, sessionStorage)) return
    // O botão voltar não recarrega: a pessoa pode estar retomando o que fazia.
    const trocouDeTela = mudouDePagina && tipoNavegacao !== 'POP'
    const loginVazio = pathname === '/login' && !haCampoPreenchido()
    if (pathname === '/login' ? loginVazio : trocouDeTela) recarregar(versaoNova)
  }, [pathname, tipoNavegacao, versaoNova])

  if (!versaoNova) return null

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-lg border bg-background p-3 text-sm shadow-lg"
    >
      <span>Nova versão disponível. Salve o que estiver preenchendo antes de atualizar.</span>
      <Button size="sm" onClick={() => recarregar(versaoNova)}>
        <RefreshCw className="mr-1 h-4 w-4" aria-hidden />
        Atualizar
      </Button>
    </div>
  )
}

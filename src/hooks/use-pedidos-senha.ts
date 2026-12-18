import { useCallback, useEffect, useState } from 'react'
import { contarPedidosSenhaAbertos, EVENTO_PEDIDOS_SENHA } from '@/services/senhas'

const INTERVALO_MS = 60_000

/**
 * Contador de pedidos de senha abertos para o menu (D-48). Só consulta quando `ativo`
 * (suporte e coordenador); atualiza a cada minuto e quando a lista de pedidos muda.
 */
export function usePedidosSenhaAbertos(ativo: boolean): number {
  const [total, setTotal] = useState(0)

  const atualizar = useCallback(async () => {
    setTotal(await contarPedidosSenhaAbertos())
  }, [])

  useEffect(() => {
    if (!ativo) {
      setTotal(0)
      return
    }
    void atualizar()
    const timer = window.setInterval(() => void atualizar(), INTERVALO_MS)
    window.addEventListener(EVENTO_PEDIDOS_SENHA, atualizar)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener(EVENTO_PEDIDOS_SENHA, atualizar)
    }
  }, [ativo, atualizar])

  return total
}

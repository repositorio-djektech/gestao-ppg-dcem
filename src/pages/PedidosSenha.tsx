import { useCallback, useEffect, useState } from 'react'
import { KeyRound, Loader2, RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SenhaProvisoria } from '@/components/senha/SenhaProvisoria'
import { toast } from '@/hooks/use-toast'
import { rotuloDoPapel } from '@/lib/usuarios/cargo'
import {
  avisarPedidosSenhaMudaram,
  dispensarPedidoSenha,
  gerarSenhaProvisoria,
  listarPedidosSenha,
  type PedidoSenha,
} from '@/services/senhas'
import type { Role } from '@/types/database'

const INTERVALO_MS = 60_000

const ROTULO_STATUS = {
  aberto: 'Aberto',
  atendido: 'Atendido',
  dispensado: 'Dispensado',
} as const

function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

interface SenhaGerada {
  senha: string
  nome: string
  email: string
}

/** Pedidos de "esqueceu a senha" (D-48). Rota liberada só a suporte e coordenador. */
export default function PedidosSenha() {
  const [pedidos, setPedidos] = useState<PedidoSenha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [gerada, setGerada] = useState<SenhaGerada | null>(null)
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    setErro(null)
    try {
      setPedidos(await listarPedidosSenha())
      setAtualizadoEm(new Date())
      avisarPedidosSenhaMudaram()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar os pedidos.')
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregar()
    // Pedido novo aparece sem precisar clicar: recarrega a cada minuto e ao voltar para a aba.
    const recarregar = () => void carregar()
    const timer = window.setInterval(recarregar, INTERVALO_MS)
    window.addEventListener('focus', recarregar)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', recarregar)
    }
  }, [carregar])

  async function gerar(pedido: PedidoSenha) {
    setOcupado(pedido.id)
    try {
      const senha = await gerarSenhaProvisoria(pedido.user_id)
      setGerada({
        senha,
        nome: pedido.profile?.name || 'usuário',
        email: pedido.profile?.email ?? '',
      })
    } catch (e) {
      toast({
        title: 'Senha não gerada',
        description: e instanceof Error ? e.message : undefined,
        variant: 'destructive',
      })
    } finally {
      setOcupado(null)
    }
  }

  async function dispensar(pedido: PedidoSenha) {
    setOcupado(pedido.id)
    try {
      await dispensarPedidoSenha(pedido.id)
      await carregar()
    } catch (e) {
      toast({
        title: 'Pedido não dispensado',
        description: e instanceof Error ? e.message : undefined,
        variant: 'destructive',
      })
    } finally {
      setOcupado(null)
    }
  }

  // Ao fechar o painel da senha, o pedido atendido sai de "Abertos". O painel fica fora da lista,
  // então a recarga automática não o fecha.
  function fecharPainel() {
    setGerada(null)
    void carregar()
  }

  const abertos = pedidos.filter((p) => p.status === 'aberto')
  const encerrados = pedidos.filter((p) => p.status !== 'aberto')

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <KeyRound className="h-6 w-6 text-primary" aria-hidden="true" />
            Pedidos de senha
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Quem esqueceu a senha aparece aqui. Confirme a identidade da pessoa (telefone ou
            pessoalmente) antes de gerar a senha provisória.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {atualizadoEm && (
            <span className="text-xs text-muted-foreground" aria-live="polite">
              Atualizado às {atualizadoEm.toLocaleTimeString('pt-BR')}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={carregar} disabled={carregando}>
            <RefreshCw
              className={`mr-2 h-4 w-4 ${carregando ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {carregando ? 'Atualizando…' : 'Atualizar'}
          </Button>
        </div>
      </header>

      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
          Abertos ({abertos.length})
        </h2>
        {carregando && pedidos.length === 0 ? (
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Carregando" />
        ) : abertos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum pedido aberto.</p>
        ) : (
          abertos.map((p) => (
            <Card key={p.id} data-testid="pedido-aberto">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate font-medium">{p.profile?.name || '(sem nome)'}</p>
                  <p className="truncate text-sm text-muted-foreground">{p.profile?.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.profile ? rotuloDoPapel(p.profile.role as Role, null) : ''} · pedido em{' '}
                    {dataHora(p.created_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => gerar(p)} disabled={ocupado === p.id}>
                    {ocupado === p.id ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    Gerar senha provisória
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => dispensar(p)}
                    disabled={ocupado === p.id}
                  >
                    Dispensar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {encerrados.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
            Encerrados recentes
          </h2>
          <ul className="divide-y rounded-md border bg-white">
            {encerrados.slice(0, 20).map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2"
              >
                <span className="truncate text-sm">
                  {p.profile?.name || '(conta removida)'}{' '}
                  <span className="text-muted-foreground">· {dataHora(p.created_at)}</span>
                </span>
                <Badge variant={p.status === 'atendido' ? 'default' : 'secondary'}>
                  {ROTULO_STATUS[p.status]}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      <SenhaProvisoria
        senha={gerada?.senha ?? null}
        nome={gerada?.nome ?? ''}
        email={gerada?.email ?? ''}
        onFechar={fecharPainel}
      />
    </section>
  )
}

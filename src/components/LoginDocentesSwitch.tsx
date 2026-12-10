import { useState } from 'react'
import { LockKeyhole, LockKeyholeOpen, Loader2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Switch } from '@/components/ui/switch'
import { useLoginDocentes } from '@/hooks/use-login-docentes'
import type { ResultadoLiberarLogin } from '@/services/login-docentes'
import { usePeriodo } from '@/hooks/use-periodo'
import { rotuloPeriodo } from '@/lib/periodos/periodo'
import { toast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

/**
 * Chave do header para suporte e coordenação (D-47): mostra se o login dos docentes está liberado
 * e, quando fechado (31/12 23:59:59), reabre depois de confirmar no modal. Só libera: o fechamento
 * é automático no fim do ano, não há botão de bloquear.
 */
export function LoginDocentesSwitch() {
  const { liberado, rotuloFechamento, liberar, liberando } = useLoginDocentes()
  const { periodo } = usePeriodo()
  const [confirmando, setConfirmando] = useState(false)

  const fechaEm = rotuloFechamento ? `Fecha automaticamente em ${rotuloFechamento}.` : ''
  const titulo = liberado
    ? `Login dos docentes liberado. ${fechaEm}`.trim()
    : 'Login dos docentes fechado para a avaliação. Clique para liberar.'

  async function confirmar() {
    const r = await liberar()
    setConfirmando(false)
    if (r.ok) {
      toast({
        title: 'Login dos docentes liberado',
        description: 'Os docentes já podem entrar e atualizar seus dados.',
      })
    } else {
      // tsconfig sem strict: a união não estreita sozinha pelo `ok`
      const falha = r as Exclude<ResultadoLiberarLogin, { ok: true }>
      toast({
        title: 'Não foi possível liberar',
        description:
          falha.motivo === 'sem_permissao'
            ? 'Só a coordenação e o suporte podem liberar o login dos docentes.'
            : falha.mensagem,
        variant: 'destructive',
      })
    }
  }

  return (
    <>
      <div
        className={cn(
          'flex items-center gap-2 rounded-full border px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium shadow-xs select-none',
          liberado
            ? 'border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
            : 'border-amber-300/70 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200',
        )}
        title={titulo}
        data-testid="login-docentes-switch"
      >
        {liberado ? (
          <LockKeyholeOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <LockKeyhole className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <label htmlFor="login-docentes-switch" className="hidden sm:inline cursor-pointer">
          Login docentes
        </label>
        <Switch
          id="login-docentes-switch"
          className="h-4 w-7 [&>span]:h-3 [&>span]:w-3 [&>span]:data-[state=checked]:translate-x-3"
          checked={liberado}
          // Só libera: com o login aberto a chave fica travada; fechado, o clique abre o modal
          disabled={liberado || liberando}
          onCheckedChange={(marcado) => {
            if (marcado && !liberado) setConfirmando(true)
          }}
          aria-label={
            liberado
              ? 'Login dos docentes liberado'
              : 'Liberar o login dos docentes (abre confirmação)'
          }
        />
        {liberando && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      </div>

      <AlertDialog
        open={confirmando}
        onOpenChange={(aberto) => !liberando && setConfirmando(aberto)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Liberar o login dos docentes?</AlertDialogTitle>
            <AlertDialogDescription>
              Os docentes poderão entrar e editar seus dados até o próximo fechamento (31/12 às
              23:59:59). Faça isso só depois de encerrar a avaliação do período{' '}
              {rotuloPeriodo(periodo).replace('–', ' - ')}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={liberando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={liberando}
              onClick={(e) => {
                // mantém o modal aberto até a resposta do servidor
                e.preventDefault()
                void confirmar()
              }}
            >
              {liberando ? 'Liberando…' : 'Liberar login'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

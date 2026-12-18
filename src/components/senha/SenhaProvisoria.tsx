import { Copy, Mail, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { toast } from '@/hooks/use-toast'
import { linkEnviarSenhaPorEmail } from '@/lib/senha-provisoria/email-senha'

interface SenhaProvisoriaProps {
  /** A senha só existe aqui enquanto o painel está aberto; nunca guardar. */
  senha: string | null
  nome: string
  email: string
  onFechar: () => void
}

/**
 * Painel que mostra a senha provisória uma única vez (D-48). A coordenação copia ou envia por
 * e-mail (`mailto:`: abre o programa de e-mail dela; nada passa por servidor nosso).
 */
export function SenhaProvisoria({ senha, nome, email, onFechar }: SenhaProvisoriaProps) {
  async function copiar() {
    if (!senha) return
    try {
      await navigator.clipboard.writeText(senha)
      toast({
        title: 'Senha copiada',
        description: 'Cole-a na mensagem para a pessoa.',
      })
    } catch {
      toast({
        title: 'Não foi possível copiar',
        description: 'Selecione a senha na tela e copie manualmente.',
        variant: 'destructive',
      })
    }
  }

  return (
    <Dialog open={senha !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Senha provisória de {nome}</DialogTitle>
          <DialogDescription>
            Ela aparece só agora. Informe-a à pessoa; no primeiro acesso o sistema pede que ela crie
            a própria senha.
          </DialogDescription>
        </DialogHeader>

        <p
          data-testid="senha-provisoria"
          className="select-all rounded-md border bg-slate-50 px-4 py-3 text-center font-mono text-2xl tracking-wider"
        >
          {senha}
        </p>

        <p className="flex items-start gap-2 text-sm text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Confirme a identidade da pessoa (telefone ou pessoalmente) antes de informar a senha. Ao
            fechar este painel, a senha não pode mais ser vista; gere outra se precisar.
          </span>
        </p>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={copiar}>
            <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
            Copiar
          </Button>
          {senha && (
            <Button type="button" variant="outline" asChild>
              <a href={linkEnviarSenhaPorEmail({ email, nome, senha })}>
                <Mail className="mr-2 h-4 w-4" aria-hidden="true" />
                Enviar por e-mail
              </a>
            </Button>
          )}
          <Button type="button" onClick={onFechar}>
            Concluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, MailCheck } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatarCpf } from '@/lib/utils'
import { solicitarResetSenha } from '@/services/senhas'
import backImgSignin from '@/assets/back-img-signin-cc601.webp'
import p2cemUfs from '@/assets/p2cem-ufs.png'

/** Mesma máscara do login: se parece CPF (só dígitos, ponto e traço), formata; senão deixa o e-mail. */
function mascarar(valor: string): string {
  const digitos = valor.replace(/\D/g, '')
  if (
    !valor.includes('@') &&
    digitos.length > 0 &&
    /^[0-9.\- ]*$/.test(valor) &&
    digitos.length <= 11
  ) {
    return formatarCpf(digitos)
  }
  return valor
}

/**
 * "Esqueceu a senha?" (D-48): pede à coordenação uma senha provisória. Pública. A resposta é
 * sempre a mesma, exista a conta ou não: ninguém descobre quem está cadastrado.
 */
export default function EsqueciSenha() {
  const [identificador, setIdentificador] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    const valor = identificador.trim()
    const digitos = valor.replace(/\D/g, '')
    const ehEmail = valor.includes('@')
    if (!ehEmail && digitos.length !== 11) {
      setErro('Informe o e-mail do seu cadastro ou o CPF completo, com 11 dígitos.')
      return
    }
    setEnviando(true)
    try {
      await solicitarResetSenha(ehEmail ? valor : digitos)
      setEnviado(true)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível enviar o pedido.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${backImgSignin})` }}
      />
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/70 via-slate-900/50 to-primary/40" />

      <div className="relative z-10 w-full max-w-md animate-fade-in-up">
        <Card className="border-0 bg-slate-200/95 shadow-2xl backdrop-blur-md">
          <CardHeader className="space-y-4 pb-4">
            <div className="flex items-center justify-center">
              <img
                src={p2cemUfs}
                alt="P²CEM - UFS"
                className="h-12 w-auto max-w-[260px] shrink-0 object-contain drop-shadow-sm"
              />
            </div>
            <CardTitle className="text-center text-lg">
              {enviado ? 'Pedido enviado' : 'Esqueceu a senha?'}
            </CardTitle>
            {!enviado && (
              <CardDescription className="text-center text-xs">
                Informe o e-mail do seu cadastro ou o seu CPF. A coordenação ou o suporte recebe o
                pedido e informa uma senha provisória.
              </CardDescription>
            )}
          </CardHeader>

          <CardContent>
            {enviado ? (
              <div className="space-y-4">
                <div className="flex gap-3">
                  <MailCheck className="h-8 w-8 shrink-0 text-emerald-600" aria-hidden="true" />
                  <p role="status" className="text-sm">
                    Se os dados informados corresponderem a uma conta de docente, auxiliar ou
                    coordenação, o pedido foi registrado e você vai receber uma senha provisória.
                    Use-a para entrar: o sistema pedirá que você crie uma nova senha.
                  </p>
                </div>
                <Button asChild className="h-10 w-full">
                  <Link to="/login">Ir para a entrada</Link>
                </Button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <Label htmlFor="identificador">E-mail ou CPF</Label>
                  <Input
                    id="identificador"
                    type="text"
                    autoComplete="username"
                    placeholder="E-mail ou CPF..."
                    value={identificador}
                    onChange={(e) => setIdentificador(mascarar(e.target.value))}
                    className="border-slate-300/80 bg-white/95"
                    required
                  />
                </div>

                {erro && (
                  <Alert className="border-red-200 bg-red-50 py-2">
                    <AlertDescription className="text-sm text-red-600">{erro}</AlertDescription>
                  </Alert>
                )}

                <Button type="submit" className="h-10 w-full" disabled={enviando}>
                  {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar pedido'}
                </Button>
                <p className="text-center text-xs text-slate-600">
                  Lembrou a senha?{' '}
                  <Link className="font-medium text-primary hover:underline" to="/login">
                    Voltar para entrar
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/hooks/use-toast'
import { SENHA_MIN, trocaDeSenhaObrigatoria, validarNovaSenha } from '@/lib/senha-provisoria/regras'
import { trocarSenha } from '@/services/senhas'

function CampoSenha(props: {
  id: string
  rotulo: string
  valor: string
  autoComplete: string
  onChange: (v: string) => void
}) {
  const [visivel, setVisivel] = useState(false)
  return (
    <div className="space-y-1.5">
      <Label htmlFor={props.id}>{props.rotulo}</Label>
      <div className="relative">
        <Input
          id={props.id}
          type={visivel ? 'text' : 'password'}
          autoComplete={props.autoComplete}
          value={props.valor}
          onChange={(e) => props.onChange(e.target.value)}
          className="pr-10"
          required
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
          aria-label={visivel ? `Ocultar ${props.rotulo}` : `Mostrar ${props.rotulo}`}
        >
          {visivel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  )
}

/** Trocar a minha senha (D-48). Obrigatória enquanto a senha for provisória: nenhuma outra tela abre. */
export default function TrocarSenha() {
  const { user, profile, reloadProfile } = useAuth()
  const navigate = useNavigate()
  const obrigatoria = trocaDeSenhaObrigatoria(profile)
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    const invalido = validarNovaSenha(atual, nova, confirmacao)
    if (invalido) {
      setErro(invalido)
      return
    }
    setSalvando(true)
    try {
      await trocarSenha(user?.email ?? '', atual, nova)
      setAtual('')
      setNova('')
      setConfirmacao('')
      toast({ title: 'Senha alterada' })
      if (obrigatoria) {
        // O banco já limpou a marca ao trocar a senha; recarrega o perfil e libera o sistema.
        await reloadProfile()
        navigate('/', { replace: true })
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível trocar a senha.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Trocar a minha senha</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {obrigatoria
            ? `Em "Senha atual", digite a senha provisória que a coordenação informou. Depois escolha a sua, com no mínimo ${SENHA_MIN} caracteres.`
            : `Informe a senha atual e escolha uma nova, com no mínimo ${SENHA_MIN} caracteres.`}
        </p>
        {obrigatoria && (
          <p role="status" className="max-w-2xl rounded-md bg-amber-100 p-3 text-sm text-amber-900">
            Para continuar, é preciso trocar a senha provisória. Nenhuma outra tela abre antes
            disso.
          </p>
        )}
      </header>

      <Card className="max-w-lg shadow-md">
        <CardContent className="p-6">
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <CampoSenha
              id="senha-atual"
              rotulo="Senha atual"
              valor={atual}
              autoComplete="current-password"
              onChange={setAtual}
            />
            <CampoSenha
              id="nova-senha"
              rotulo="Nova senha"
              valor={nova}
              autoComplete="new-password"
              onChange={setNova}
            />
            <CampoSenha
              id="confirma-senha"
              rotulo="Repita a nova senha"
              valor={confirmacao}
              autoComplete="new-password"
              onChange={setConfirmacao}
            />
            {erro && (
              <Alert className="border-red-200 bg-red-50 py-2">
                <AlertDescription className="text-sm text-red-600">{erro}</AlertDescription>
              </Alert>
            )}
            <Button type="submit" disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar nova senha'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </section>
  )
}

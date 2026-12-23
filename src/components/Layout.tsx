import { useState } from 'react'
import { Outlet, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { AppSidebar } from './AppSidebar'
import { AppHeader } from './AppHeader'
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt'
import { Loader2, TriangleAlert } from 'lucide-react'
import { useLoginDocentes } from '@/hooks/use-login-docentes'
import { trocaDeSenhaObrigatoria } from '@/lib/senha-provisoria/regras'

/** Rota da troca de senha: a única liberada enquanto a senha for provisória (D-48). */
export const ROTA_TROCAR_SENHA = '/trocar-senha'

export function Layout() {
  const { session, loading, role, profile, profileLoading } = useAuth()
  const { avisoFechamento, rotuloFechamento } = useLoginDocentes()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024
    }
    return true
  })

  // Espera o perfil: sem ele não dá para saber se a senha é provisória (evita abrir telas antes do redirecionamento).
  if (loading || (session && !profile && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-neutral-950">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!session && location.pathname !== '/login') {
    return <Navigate to="/login" replace />
  }

  if (session && location.pathname === '/login') {
    return <Navigate to="/" replace />
  }

  // Senha provisória (D-48): até trocar, só a tela de troca abre. O banco também recusa escrita
  // (papel `senha_pendente`); a leitura segue a política atual das tabelas.
  if (session && trocaDeSenhaObrigatoria(profile) && location.pathname !== ROTA_TROCAR_SENHA) {
    return <Navigate to={ROTA_TROCAR_SENHA} replace />
  }

  if (!session) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-neutral-950 w-full">
        <Outlet />
      </main>
    )
  }

  return (
    <div className="flex h-screen h-[100dvh] w-full overflow-hidden bg-slate-100/70 dark:bg-neutral-950">
      {/* Sidebar lateral com borda direita */}
      <AppSidebar open={sidebarOpen} setOpen={setSidebarOpen} />
      <div className="flex flex-1 flex-col min-w-0 w-full overflow-hidden">
        <AppHeader
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        />
        {/* Aviso aos docentes nos últimos 7 dias antes do fechamento anual (D-47) */}
        {role === 'docente' && avisoFechamento && rotuloFechamento && (
          <div
            role="status"
            className="flex shrink-0 items-start gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              O sistema fecha para docentes em <strong>{rotuloFechamento}</strong>. Conclua suas
              atualizações antes disso: depois, só a coordenação acessa até a liberação.
            </span>
          </div>
        )}
        {/* Área interna de conteúdo: fundo com contraste suave e sombra sutil para destaque */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6 shadow-inner flex flex-col min-h-0">
          <Outlet />
        </main>
      </div>
      {/* Banner discreto e elegante de instalação PWA */}
      <PwaInstallPrompt />
    </div>
  )
}

export default Layout

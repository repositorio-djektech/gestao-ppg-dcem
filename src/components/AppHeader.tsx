import { Button } from '@/components/ui/button'
import { PanelLeftClose, PanelLeftOpen, Calendar } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BuscaPessoas } from '@/components/BuscaPessoas'
import { useAuth } from '@/hooks/use-auth'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { usePeriodo } from '@/hooks/use-periodo'
import { rotuloPeriodo } from '@/lib/periodos/periodo'
import { LoginDocentesSwitch } from '@/components/LoginDocentesSwitch'
import { podeAlterarLoginDocentes } from '@/services/permissoes'

interface AppHeaderProps {
  onToggleSidebar?: () => void
  sidebarOpen?: boolean
}

export function AppHeader({ onToggleSidebar, sidebarOpen }: AppHeaderProps = {}) {
  const { periodo } = usePeriodo()
  const { isSuporte, isCoordenador, role } = useAuth()
  // Configurações (períodos) só abre para suporte e coordenação (D-32)
  const podeAbrirConfiguracoes = Boolean(isSuporte || isCoordenador)
  return (
    <header className="flex h-16 shrink-0 items-center justify-between bg-white dark:bg-neutral-900 px-3 sm:px-4 md:px-6 z-10 border-b border-neutral-200 dark:border-neutral-800 shadow-sm">
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 mr-2">
        {/* Toggle da sidebar no HEADER: quando fechada aparece no desktop e mobile; quando aberta aparece apenas no mobile (pois no desktop fica dentro da sidebar) */}
        {onToggleSidebar && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            className={cn(
              'h-9 w-9 shrink-0 text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors',
              sidebarOpen && 'lg:hidden',
            )}
            title={sidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
            aria-label={sidebarOpen ? 'Recolher menu lateral' : 'Expandir menu lateral'}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-5 w-5" />
            ) : (
              <PanelLeftOpen className="h-5 w-5" />
            )}
          </Button>
        )}

        {/* Busca geral de pessoas (docentes e discentes) */}
        <BuscaPessoas />
      </div>

      {/* Extremidade DIREITA do header: período de avaliação ativo (D-32); abre as Configurações */}
      <div className="flex items-center shrink-0">
        {/* Suporte e coordenação veem a chave do login dos docentes no lugar do badge (D-47) */}
        {podeAlterarLoginDocentes(role) ? (
          <LoginDocentesSwitch />
        ) : (
          (() => {
            const badge = (
              <Badge
                variant="outline"
                className={cn(
                  'font-mono text-xs sm:text-sm px-2.5 sm:px-3 py-1 bg-primary/10 text-primary border border-primary/25 rounded-full flex items-center gap-1.5 shadow-xs select-none font-medium',
                  podeAbrirConfiguracoes
                    ? 'hover:bg-primary/20 cursor-pointer transition-colors'
                    : 'hover:bg-primary/10 cursor-default pointer-events-none transition-none',
                )}
                title={
                  podeAbrirConfiguracoes
                    ? `Período de avaliação CAPES: ${periodo.nome}. Clique para abrir as Configurações`
                    : `Período de avaliação CAPES: ${periodo.nome}`
                }
              >
                <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{rotuloPeriodo(periodo).replace('–', ' - ')}</span>
              </Badge>
            )
            return podeAbrirConfiguracoes ? (
              <Link
                to="/configuracoes"
                className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Abrir Configurações (período de avaliação)"
              >
                {badge}
              </Link>
            ) : (
              badge
            )
          })()
        )}
      </div>
    </header>
  )
}

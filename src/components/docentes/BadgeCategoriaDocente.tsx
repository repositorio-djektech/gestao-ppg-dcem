import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

/** Molde único dos badges de categoria do docente (o mesmo da lista de Docentes). */
const ESTILOS: Record<
  string,
  { rotulo: string; variant: 'secondary' | 'outline'; classe: string }
> = {
  permanente: {
    rotulo: 'Permanente',
    variant: 'secondary',
    classe: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  colaborador: {
    rotulo: 'Colaborador',
    variant: 'outline',
    classe: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  visitante: {
    rotulo: 'Visitante',
    variant: 'outline',
    classe: 'bg-purple-50 text-purple-800 border-purple-300',
  },
  jdp: {
    rotulo: 'JDP',
    variant: 'secondary',
    classe: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
}

function chaveDaCategoria(categoria: string | null | undefined): string {
  return String(categoria ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Categoria do docente (Permanente, Colaborador, Visitante, JDP) como badge. Aceita a chave
 * (`permanente`) ou o rótulo (`Permanente`). Sem categoria reconhecida: nada, ou o badge cinza
 * "Sem categoria" quando `mostrarSemCategoria`.
 */
export function BadgeCategoriaDocente({
  categoria,
  mostrarSemCategoria = false,
  className,
}: {
  categoria: string | null | undefined
  mostrarSemCategoria?: boolean
  className?: string
}) {
  const estilo = ESTILOS[chaveDaCategoria(categoria)]
  if (!estilo) {
    if (!mostrarSemCategoria) return null
    return (
      <Badge
        variant="outline"
        className={cn(
          'bg-slate-100 text-slate-600 border-slate-200 text-[10px] font-semibold w-fit',
          className,
        )}
      >
        Sem categoria
      </Badge>
    )
  }
  return (
    <Badge
      variant={estilo.variant}
      className={cn(estilo.classe, 'text-[10px] font-semibold w-fit', className)}
    >
      {estilo.rotulo}
    </Badge>
  )
}

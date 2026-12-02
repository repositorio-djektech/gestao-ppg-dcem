import { Badge } from '@/components/ui/badge'
import { toTitleCase } from '@/lib/titleCase'

/**
 * Docentes do PPG vinculados a um registro, como badges com o nome completo (escrito de forma
 * natural) e cada um em uma linha só. Docente inativo aparece em laranja.
 */
export function BadgesDocentes({
  docentes,
}: {
  docentes: Array<{ id: number; nome: string; status?: boolean | null }>
}) {
  if (docentes.length === 0) return <span className="text-slate-400">—</span>
  return (
    <div className="flex flex-col items-start gap-1">
      {docentes.map((d) => {
        const nome = toTitleCase(d.nome).trim()
        const inativo = d.status === false
        return (
          <Badge
            key={d.id}
            variant={inativo ? 'outline' : 'secondary'}
            className={
              inativo
                ? 'border-orange-300 bg-orange-50 text-orange-600 text-[11px] font-medium'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-normal'
            }
            title={inativo ? `${nome} (inativo no programa)` : nome}
          >
            {nome}
          </Badge>
        )
      })}
    </div>
  )
}

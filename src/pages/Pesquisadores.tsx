import { useEffect, useMemo, useState } from 'react'
import { Microscope } from 'lucide-react'
import { CrudPage } from '@/components/crud/CrudPage'
import { Badge } from '@/components/ui/badge'
import { DocenteNome } from '@/components/docentes/DocenteNome'
import type { ColumnDef, FieldDef } from '@/components/crud/types'
import { useAuth } from '@/hooks/use-auth'
import { pesquisadoresService } from '@/services/pesquisadores'
import { docentesService } from '@/services/docentes'
import type { Docente, Pesquisador } from '@/types/database'
import { exibirMesAno } from '@/lib/datas/mes-ano'
import { normalizarNomePessoa } from '@/lib/normalizacao'
import {
  aplicarConclusaoNoFormPesquisador,
  prepararPesquisadorParaGravar,
  rotuloStatusPesquisador,
  statusEfetivoPesquisador,
} from '@/lib/pesquisadores/status'
import {
  aplicarSupervisorSelecionado,
  opcoesDeSupervisor,
  pesquisadoresVisiveisAoDocente,
} from '@/lib/pesquisadores/supervisor'
import { visaoRestritaDoDocente } from '@/lib/usuarios/avaliador'

/**
 * Pesquisadores (D-55, H-43): pós-doutorandos supervisionados por docentes do programa. Não são
 * discentes. No lugar de "Orientador", a tela tem "Supervisor", escrito como a orientação.
 */
const emptyForm = {
  nome: '',
  data_ingresso: '',
  status: 'em_andamento',
  ano_conclusao: '',
  supervisor: '',
  docente_supervisor_id: '',
  link_comprovacao: '',
  observacoes: '',
}

const statusColors: Record<string, string> = {
  em_andamento: 'bg-emerald-50 text-emerald-700',
  concluido: 'bg-blue-50 text-blue-700',
  desligado: 'bg-red-50 text-red-700',
}

export default function Pesquisadores() {
  const { role, profile } = useAuth()
  const docenteIdLogado = profile?.docente_id
  const isDocente = role === 'docente'
  const [docentes, setDocentes] = useState<Docente[]>([])

  useEffect(() => {
    docentesService
      .list()
      .then(setDocentes)
      .catch(() => {})
  }, [])

  const docenteMap = useMemo(() => new Map(docentes.map((d) => [d.id, d])), [docentes])

  const service = useMemo(
    () => ({
      ...pesquisadoresService,
      // D-25: o docente vê os pesquisadores que supervisiona e os sem supervisor
      list: async () => {
        const todos = await pesquisadoresService.list()
        return visaoRestritaDoDocente(role, profile?.avaliador)
          ? pesquisadoresVisiveisAoDocente(todos, docenteIdLogado)
          : todos
      },
    }),
    [role, profile?.avaliador, docenteIdLogado],
  )

  const columns: ColumnDef<Pesquisador>[] = useMemo(
    () => [
      {
        key: 'nome',
        label: 'Nome',
        mobileTitle: true,
        className: 'text-left font-medium text-slate-900',
        headerClassName: 'text-left font-semibold text-slate-700',
      },
      {
        key: 'data_ingresso',
        label: 'Ingresso',
        mobileSupport: true,
        className: 'text-center',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (p) =>
          exibirMesAno(p.data_ingresso) ? (
            <span className="font-mono text-xs">{exibirMesAno(p.data_ingresso)}</span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'status',
        label: 'Status',
        mobileSupport: true,
        className: 'text-center',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (p) => {
          const efetivo = statusEfetivoPesquisador(p)
          return (
            <div className="flex justify-start md:justify-center items-center">
              <Badge
                variant="secondary"
                className={`border-0 whitespace-nowrap ${statusColors[efetivo] ?? ''}`}
              >
                {rotuloStatusPesquisador(efetivo)}
              </Badge>
            </div>
          )
        },
      },
      {
        key: 'supervisor',
        label: 'Supervisor',
        mobileSupport: true,
        className: 'text-left',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (p) => {
          const docente = p.docente_supervisor_id ? docenteMap.get(p.docente_supervisor_id) : null
          if (docente) {
            return (
              <div className="flex flex-col items-start gap-1">
                <DocenteNome
                  nome={docente.nome}
                  status={docente.status}
                  className="font-medium text-xs"
                />
                <Badge
                  variant="outline"
                  className="text-[10px] px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-300 font-normal whitespace-nowrap"
                >
                  vinculado
                </Badge>
              </div>
            )
          }
          if (p.supervisor && p.supervisor.trim()) {
            return (
              <span className="text-xs text-slate-700 font-medium">
                {normalizarNomePessoa(p.supervisor)}
              </span>
            )
          }
          return <span className="text-slate-400 text-xs">—</span>
        },
      },
      {
        key: 'ano_conclusao',
        label: 'Conclusão',
        mobileSupport: true,
        className: 'text-center',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (p) => {
          const conclusao = exibirMesAno(p.ano_conclusao)
          return conclusao ? (
            <span className="font-semibold text-slate-800 text-xs whitespace-nowrap">
              {conclusao}
            </span>
          ) : (
            <span className="text-slate-400 text-xs">—</span>
          )
        },
      },
    ],
    [docenteMap],
  )

  const initialEmptyForm = useMemo(() => {
    if (isDocente && docenteIdLogado) {
      const meu = docentes.find((d) => d.id === docenteIdLogado)
      return {
        ...emptyForm,
        docente_supervisor_id: String(docenteIdLogado),
        supervisor: meu ? meu.nome : '',
      }
    }
    return emptyForm
  }, [isDocente, docenteIdLogado, docentes])

  const fields: FieldDef[] = useMemo(
    () => [
      {
        key: 'nome',
        label: 'Nome Completo',
        type: 'text',
        required: true,
        placeholder: 'Nome completo do pesquisador',
      },
      {
        key: 'data_ingresso',
        label: 'Ingresso (mês/ano)',
        type: 'month',
        required: true,
        placeholder: 'Selecione mês e ano de ingresso...',
        helperText: 'Mês e ano de início do pós-doutorado no programa',
      },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        required: true,
        options: [
          { value: 'em_andamento', label: 'Em andamento' },
          { value: 'concluido', label: 'Concluído' },
          { value: 'desligado', label: 'Desligado' },
        ],
        helperText:
          'Definido pela conclusão (mês/ano): sem conclusão ou mês futuro = Em andamento; a partir do mês da conclusão = Concluído. Desligado é marcado manualmente.',
      },
      {
        key: 'ano_conclusao',
        label: 'Conclusão (mês/ano)',
        type: 'month',
        placeholder: 'Selecione mês e ano de conclusão...',
        helperText: 'Atualiza o status automaticamente.',
        onValueChangeWithFormData: (val, currentData) =>
          aplicarConclusaoNoFormPesquisador(currentData, val),
      },
      {
        key: 'docente_supervisor_id',
        label: isDocente ? 'Supervisor (Você)' : 'Supervisor (docente)',
        type: 'select',
        required: isDocente,
        options: opcoesDeSupervisor(role, docenteIdLogado, docentes),
        placeholder: 'Selecione o docente supervisor...',
        helperText: isDocente
          ? 'Como docente, você só pode vincular supervisões a si mesmo.'
          : 'Docente vinculado que supervisiona o pesquisador',
        onValueChangeWithFormData: (val, currentData) =>
          aplicarSupervisorSelecionado({
            role,
            docenteIdLogado,
            valorSelecionado: val,
            docentes,
            formAtual: currentData,
          }),
      },
      {
        key: 'link_comprovacao',
        label: 'Link de Comprovação',
        type: 'url',
        placeholder: 'https://...',
        helperText: 'Termo de compromisso ou documento comprobatório',
      },
      { key: 'observacoes', label: 'Observações', type: 'textarea', rows: 2 },
    ],
    [docentes, isDocente, role, docenteIdLogado],
  )

  return (
    <CrudPage
      title="Pesquisadores"
      icon={<Microscope className="h-6 w-6 text-primary shrink-0" />}
      description="Pós-doutorandos supervisionados por docentes do programa (não são discentes)."
      service={service as any}
      columns={columns}
      fields={fields}
      emptyForm={initialEmptyForm}
      searchKey="nome"
      entityName="Pesquisador"
      tableName="pesquisadores"
      tableHeaderClassName="bg-[#e9effc] sticky top-0 z-10"
      tableHeaderRowClassName="bg-[#e9effc] hover:bg-[#e9effc]"
      actionsHeaderClassName="text-left font-semibold text-slate-700"
      transformSubmitData={(data) => prepararPesquisadorParaGravar(data)}
    />
  )
}

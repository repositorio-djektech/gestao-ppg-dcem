import { useState, useEffect, useMemo, useCallback } from 'react'
import { CrudPage } from '@/components/crud/CrudPage'
import type { ColumnDef, FieldDef } from '@/components/crud/types'
import { patentesService } from '@/services/patentes'
import { impactoSocialService } from '@/services/impacto-social'
import { impactosVinculosService } from '@/services/impactos-vinculos'
import { patentesDocentesService } from '@/services/vinculos-docentes-registro'
import { useAutoriaDocente } from '@/hooks/use-autoria-docente'
import { Badge } from '@/components/ui/badge'
import { BadgesDocentes } from '@/components/BadgesDocentes'
import { Lightbulb } from 'lucide-react'
import type { Patente, ImpactoSocial } from '@/types/database'
import {
  SeletorImpactos,
  BadgesImpactosListagem,
} from '@/components/impacto-social/SeletorImpactos'
import {
  campoComprovantePdf,
  campoProjetoVinculadoDoDocente,
  campoLinhaVinculada,
} from '@/components/crud/campos-extras'

import { useDiscentesVinculados } from '@/components/crud/discentes-vinculados'
import { patentesDiscentesService } from '@/services/vinculos-discentes-registro'
const emptyForm = {
  titulo: '',
  tipo: '',
  status: 'Pendente',
  autores: '',
  inpi: '',
  com_discente_egresso: false,
  discentes_egressos: '',
  comprovante_url: '',
  projeto_id: '',
  linha_pesquisa_id: '',
  link_comprovacao: '',
  observacoes: '',
  impactos_vinculados_ids: [] as number[],
}

const statusColors: Record<string, string> = {
  Concessão: 'bg-emerald-50 text-emerald-700',
  Licenciamento: 'bg-blue-50 text-blue-700',
  Pendente: 'bg-amber-50 text-amber-700',
}

const OPCOES_TIPO_INPI = [
  { value: 'Patente de Invenção (PI)', label: 'Patente de Invenção (PI)' },
  { value: 'Modelo de Utilidade (MU)', label: 'Modelo de Utilidade (MU)' },
  { value: 'Certificado de Adição', label: 'Certificado de Adição' },
  { value: 'Desenho Industrial', label: 'Desenho Industrial' },
  { value: 'Programa de Computador', label: 'Programa de Computador' },
  { value: 'Topografia de Circuitos', label: 'Topografia de Circuitos' },
  { value: 'Marca', label: 'Marca' },
]

export default function PatentesPage() {
  const autoria = useAutoriaDocente(patentesDocentesService, 'patente_id')
  const [impactos, setImpactos] = useState<ImpactoSocial[]>([])
  const [vinculosPorRegistro, setVinculosPorRegistro] = useState<Record<number, number[]>>({})

  const impactosMap = useMemo(() => {
    const map: Record<number, ImpactoSocial> = {}
    impactos.forEach((imp) => {
      map[imp.id] = imp
    })
    return map
  }, [impactos])

  const carregarDadosVinculos = useCallback(async () => {
    try {
      const [listaImpactos, vinculos] = await Promise.all([
        impactoSocialService.list(),
        impactosVinculosService.listarPorEntidade('patentes'),
      ])
      setImpactos(listaImpactos || [])

      const porRegistro: Record<number, number[]> = {}
      ;(vinculos || []).forEach((v) => {
        const rId = Number(v.entidade_id)
        if (!porRegistro[rId]) porRegistro[rId] = []
        porRegistro[rId].push(Number(v.impacto_social_id))
      })
      setVinculosPorRegistro(porRegistro)
    } catch (err) {
      console.error('Erro ao carregar impactos e vínculos de patentes:', err)
    }
  }, [])

  useEffect(() => {
    carregarDadosVinculos()
  }, [carregarDadosVinculos])

  const discentesVinc = useDiscentesVinculados(patentesDiscentesService)
  const customService = useMemo(() => {
    return {
      ...patentesService,
      // D-27: o docente só vê as patentes vinculadas a ele
      list: async () => autoria.filtrarLista(await patentesService.list()),
      create: async (item: Partial<Patente>) => {
        const itemAny = item as any
        const impactosIds: number[] = itemAny.impactos_vinculados_ids || []
        const docentesIds: number[] | undefined = itemAny.docentes_autores_ids
        const payload = { ...item }
        delete (payload as any).impactos_vinculados_ids
        delete (payload as any).docentes_autores_ids
        if (!payload.tipo) {
          payload.tipo = null
        }

        const novo = await patentesService.create(payload)
        if (novo?.id) {
          // O vínculo vem antes dos impactos: a RLS dos impactos depende dele
          await autoria.salvarVinculos(Number(novo.id), docentesIds, true)
          await impactosVinculosService.sincronizarVinculosRegistro(
            'patentes',
            Number(novo.id),
            impactosIds,
          )
          await carregarDadosVinculos()
        }
        return novo
      },
      update: async (id: number | string, item: Partial<Patente>) => {
        const itemAny = item as any
        const impactosIds: number[] = itemAny.impactos_vinculados_ids || []
        const docentesIds: number[] | undefined = itemAny.docentes_autores_ids
        const payload = { ...item }
        delete (payload as any).impactos_vinculados_ids
        delete (payload as any).docentes_autores_ids
        if (!payload.tipo) {
          payload.tipo = null
        }

        const atualizado = await patentesService.update(id, payload)
        await autoria.salvarVinculos(Number(id), docentesIds, false)
        await impactosVinculosService.sincronizarVinculosRegistro(
          'patentes',
          Number(id),
          impactosIds,
        )
        await carregarDadosVinculos()
        return atualizado
      },
      remove: async (id: number | string) => {
        // Os impactos saem antes: depois de apagar a patente o vínculo some e a RLS não deixaria
        await impactosVinculosService.sincronizarVinculosRegistro('patentes', Number(id), [])
        await patentesService.remove(id)
        await carregarDadosVinculos()
      },
    }
  }, [carregarDadosVinculos, autoria.filtrarLista, autoria.salvarVinculos])
  const servicoFinal = useMemo(
    () => discentesVinc.envolverServico(customService),
    [customService, discentesVinc.envolverServico],
  )

  const columns: ColumnDef<Patente>[] = [
    {
      key: 'titulo',
      label: 'Título',
      className: 'font-medium text-slate-900 min-w-[16rem] !whitespace-normal',
      // Título em no máximo 3 linhas
      render: (p) => (
        <div className="line-clamp-3" title={p.titulo}>
          {p.titulo}
        </div>
      ),
    },
    {
      key: 'tipo',
      label: 'Tipo',
      render: (p) =>
        p.tipo ? (
          <Badge
            variant="secondary"
            className="border-0 bg-indigo-50 text-indigo-700 whitespace-nowrap text-xs"
          >
            {p.tipo}
          </Badge>
        ) : (
          <span className="text-slate-400 text-xs">—</span>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (p) => (
        <Badge variant="secondary" className={`border-0 ${statusColors[p.status] ?? ''}`}>
          {p.status}
        </Badge>
      ),
    },
    {
      key: 'autores',
      label: 'Autores DCEM',
      className: '!whitespace-normal',
      // Só os docentes do PPG vinculados à patente
      render: (p) => (
        <BadgesDocentes docentes={autoria.docentesVinculadosAoRegistro(Number(p.id))} />
      ),
    },
    {
      key: 'inpi',
      label: 'INPI',
      render: (p) => <span className="font-mono text-sm text-slate-600">{p.inpi || '-'}</span>,
    },
    {
      key: 'impactos' as any,
      label: 'Impacto',
      render: (p) => (
        <BadgesImpactosListagem impactosIds={vinculosPorRegistro[p.id]} impactosMap={impactosMap} />
      ),
    },
  ]

  const fields: FieldDef[] = [
    { key: 'titulo', label: 'Título da Patente', type: 'text', required: true },
    {
      key: 'tipo',
      label: 'Tipo de Propriedade Intelectual (INPI)',
      type: 'select',
      required: false,
      placeholder: 'Selecione o tipo do INPI...',
      options: OPCOES_TIPO_INPI,
      helperText:
        'Classificação oficial conforme o Instituto Nacional da Propriedade Industrial (INPI)',
    },
    {
      key: 'status',
      label: 'Status',
      type: 'select',
      options: [
        { value: 'Pendente', label: 'Pendente' },
        { value: 'Concessão', label: 'Concessão' },
        { value: 'Licenciamento', label: 'Licenciamento' },
      ],
    },
    {
      key: 'autores',
      label: 'Autores',
      type: 'text',
      required: true,
      placeholder: 'Ex: Silva, J.; Mendes, A.',
    },
    {
      key: 'inpi',
      label: 'Registro INPI',
      type: 'text',
      required: true,
      placeholder: 'Número do registro no INPI',
    },
    {
      key: 'ano_deposito',
      label: 'Ano de Depósito / Concessão',
      type: 'number',
      placeholder: 'Ex: 2025',
      helperText: 'Usado nos indicadores CAPES (DPPn/DPPi). Sem ele, usa-se o ano de cadastro.',
    },
    {
      key: 'com_discente_egresso',
      label: 'Com autoria de discente ou egresso',
      type: 'switch',
      helperText: 'Entra no DPPDE (Ficha CAPES, item 2.2.3), além do DPPn/DPPi.',
    },
    {
      key: 'discentes_egressos',
      label: 'Discentes / Egressos autores',
      type: 'text',
      placeholder: 'Ex: Maria Souza (egressa 2023); João Lima (discente)',
      helperText: 'Nomes e vínculo, como evidência para a avaliação.',
    },
    campoProjetoVinculadoDoDocente(['docentes_autores_ids']),
    campoLinhaVinculada(),
    campoComprovantePdf('patentes', 'Comprovante da Patente (PDF)'),
    {
      key: 'link_comprovacao',
      label: 'Link de Comprovação (INPI / Carta Patente)',
      type: 'url',
      placeholder: 'https://...',
      helperText: 'Link para consulta da patente ou certificado',
    },
    {
      key: 'impactos_vinculados_ids',
      label: 'Impactos Sociais Vinculados',
      type: 'text',
      customRender: ({ formData, setFormData, submitting }) => {
        let selecionados: number[] = formData.impactos_vinculados_ids
        if (selecionados === undefined && formData.id) {
          selecionados = vinculosPorRegistro[formData.id] || []
        }
        selecionados = selecionados || []

        return (
          <SeletorImpactos
            impactosDisponiveis={impactos}
            impactosSelecionadosIds={selecionados}
            disabled={submitting}
            onChange={(novosIds) => {
              setFormData({
                ...formData,
                impactos_vinculados_ids: novosIds,
              })
            }}
          />
        )
      },
    },
    ...(autoria.campoDocentesAutores ? [autoria.campoDocentesAutores] : []),
    discentesVinc.campo,
    { key: 'observacoes', label: 'Observações', type: 'textarea' },
  ]

  return (
    <CrudPage
      title="Patentes"
      icon={<Lightbulb className="h-6 w-6 text-primary shrink-0" />}
      description="Gerencie as patentes do programa."
      service={servicoFinal}
      columns={columns}
      fields={fields}
      emptyForm={emptyForm}
      searchKey="titulo"
      camposVaziosComoNulo={['comprovante_url']}
      entityName="Patente"
      tableName="patentes"
      printModule="patentes"
      getContextoItem={(item) => ({
        docentesVinculadosIds: autoria.docentesDoRegistro(Number(item.id)),
      })}
    />
  )
}

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { CrudPage } from '@/components/crud/CrudPage'
import type { ColumnDef, FieldDef } from '@/components/crud/types'
import { orientacoesService, validarPapelAntesDeSalvar } from '@/services/orientacoes'
import { docentesService } from '@/services/docentes'
import { discentesService } from '@/services/discentes'
import { pesquisadoresService } from '@/services/pesquisadores'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { BookUser, Eye, Edit, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DetalhesOrientacaoDialog } from '@/components/orientacoes/DetalhesOrientacaoDialog'
import { projetosPesquisaService } from '@/services/projetos-pesquisa'
import { linhasPesquisaService } from '@/services/linhas-pesquisa'
import type { Orientacao } from '@/types/database'
import { calcularStatusEfetivoOrientacao } from '@/lib/orientacoes/status'
import {
  classeBadgeTipoOrientacao,
  formatarDataOrientacao,
  semDatasDefinidas,
  filtrarOrientacoesDoDocente,
} from '@/lib/orientacoes/exibicao'
import { useAuth } from '@/hooks/use-auth'
import { mapaIngressoPorDiscente, aplicarDiscenteNoForm } from '@/lib/orientacoes/inicio'
import { OPCOES_TIPO_ORIENTACAO, ehTipoPosDoutorado } from '@/lib/orientacoes/tipos'
import {
  campoLinhaVinculada,
  campoProjetoVinculadoDoDocente,
} from '@/components/crud/campos-extras'
import { aplicarSugestaoTermino } from '@/lib/orientacoes/previsao'
import {
  ROTULO_PAPEL,
  opcoesDePapel,
  papelAoMudarTipo,
  papelDaOrientacao,
} from '@/lib/orientacoes/papel'
import { compararNomes } from '@/lib/ordenacao'
import { FiltroSegmentado } from '@/components/FiltroSegmentado'
import { visaoRestritaDoDocente } from '@/lib/usuarios/avaliador'
import {
  orientacaoDoTipo,
  orientacaoNaSituacao,
  OPCOES_FILTRO_TIPO_ORIENTACAO,
  OPCOES_FILTRO_SITUACAO,
  type FiltroTipoOrientacao,
  type FiltroSituacao,
} from '@/lib/filtros/segmentos'

const emptyForm = {
  docente_id: '',
  discente_id: '',
  pesquisador_id: '',
  tipo: '',
  papel_orientacao: 'orientador',
  inicio: '',
  fim: '',
  titulo_trabalho: '',
  linha_pesquisa_id: '',
  projeto_id: '',
  cancelado: false,
  link_comprovacao: '',
  observacoes: '',
}

const statusColors: Record<string, string> = {
  ativo: 'bg-emerald-50 text-emerald-700',
  em_andamento: 'bg-emerald-50 text-emerald-700',
  concluido: 'bg-blue-50 text-blue-700',
  cancelado: 'bg-red-50 text-red-700',
}

const statusLabels: Record<string, string> = {
  ativo: 'Em andamento',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

const Traco = () => <span className="text-slate-400 text-xs">—</span>

export default function Orientacoes() {
  const { role, profile } = useAuth()
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoOrientacao>('todos')
  const [filtroSituacao, setFiltroSituacao] = useState<FiltroSituacao>('todas')
  const filtroExtra = useCallback(
    (o: Orientacao) =>
      orientacaoDoTipo(o.tipo, filtroTipo) && orientacaoNaSituacao(o, filtroSituacao),
    [filtroTipo, filtroSituacao],
  )
  const docenteIdLogado = profile?.docente_id
  // Orientadores já cadastrados dos discentes, para o papel mostrado na lista e a validação (D-52)
  const [discentesLista, setDiscentesLista] = useState<
    Array<{ id: number; docente_orientador_id?: number | null }>
  >([])
  const docenteMapRef = useRef<Record<string, string>>({})
  // D-27: o docente só vê as próprias orientações e coorientações
  const service = useMemo(
    () => ({
      ...orientacoesService,
      list: async () => {
        const todas = await orientacoesService.list()
        const visiveis = visaoRestritaDoDocente(role, profile?.avaliador)
          ? filtrarOrientacoesDoDocente(todas, docenteIdLogado)
          : todas
        // Docentes em ordem alfabética (P-35); dentro de cada docente, as mais recentes primeiro
        const docentes = await docentesService.list().catch(() => [])
        const nomePorId = new Map<number, string>(
          docentes.map((d: any): [number, string] => [Number(d.id), d.nome]),
        )
        return [...visiveis].sort(
          (a, b) =>
            compararNomes(
              nomePorId.get(Number(a.docente_id)),
              nomePorId.get(Number(b.docente_id)),
            ) || String(b.inicio ?? '').localeCompare(String(a.inicio ?? '')),
        )
      },
      // D-52: confere o papel (orientador/coorientador) antes de gravar e tira os campos de tela
      create: async (item: Partial<Orientacao>) =>
        orientacoesService.create(
          await validarPapelAntesDeSalvar(item, null, (id) => docenteMapRef.current[String(id)]),
        ),
      update: async (id: number | string, item: Partial<Orientacao>) =>
        orientacoesService.update(
          id,
          await validarPapelAntesDeSalvar(item, id, (d) => docenteMapRef.current[String(d)]),
        ),
    }),
    [role, docenteIdLogado],
  )
  // Docente só grava orientação em seu nome (RLS): o formulário novo já vem com ele
  const formularioVazio = useMemo(
    () => ({
      ...emptyForm,
      docente_id: role === 'docente' && docenteIdLogado ? String(docenteIdLogado) : '',
    }),
    [role, docenteIdLogado],
  )
  const [docenteMap, setDocenteMap] = useState<Record<string, string>>({})
  const [projetoMap, setProjetoMap] = useState<Record<string, string>>({})
  const [linhaMap, setLinhaMap] = useState<Record<string, string>>({})
  // Orientação aberta no diálogo de detalhes (TCC e produção do discente, P-35)
  const [detalhe, setDetalhe] = useState<Orientacao | null>(null)
  const [discenteMap, setDiscenteMap] = useState<Record<string, string>>({})
  // Pós-doutorado (D-55): a pessoa da orientação é um pesquisador, não um discente
  const [pesquisadorMap, setPesquisadorMap] = useState<Record<string, string>>({})
  const [pesquisadorIngressoMap, setPesquisadorIngressoMap] = useState<Record<string, string>>({})
  // Mês e ano de ingresso de cada discente: vira o início da orientação ao escolher o discente (D-28)
  const [discenteIngressoMap, setDiscenteIngressoMap] = useState<Record<string, string>>({})

  useEffect(() => {
    projetosPesquisaService
      .list()
      .then((items) =>
        setProjetoMap(Object.fromEntries(items.map((p) => [String(p.id), p.titulo]))),
      )
      .catch(() => {})
    linhasPesquisaService
      .list()
      .then((items) => setLinhaMap(Object.fromEntries(items.map((l) => [String(l.id), l.nome]))))
      .catch(() => {})
    docentesService.list().then((items: any[]) => {
      const m: Record<string, string> = {}
      items.forEach((d) => {
        m[d.id] = d.nome
      })
      setDocenteMap(m)
      docenteMapRef.current = m
    })
    discentesService.list().then((items: any[]) => {
      setDiscentesLista(items)
      const m: Record<string, string> = {}
      items.forEach((d) => {
        m[d.id] = d.nome
      })
      setDiscenteMap(m)
      setDiscenteIngressoMap(mapaIngressoPorDiscente(items))
    })
    pesquisadoresService
      .list()
      .then((items) => {
        setPesquisadorMap(Object.fromEntries(items.map((p) => [String(p.id), p.nome])))
        setPesquisadorIngressoMap(mapaIngressoPorDiscente(items))
      })
      .catch(() => {})
  }, [])

  const docenteOptionsLoader = async () => {
    const todos = await docentesService.list()
    // Docente só escolhe a si mesmo (a RLS não deixa gravar em nome de outro)
    const items =
      role === 'docente'
        ? todos.filter((d: any) => Number(d.id) === Number(docenteIdLogado))
        : todos
    return items.map((d: any) => ({ value: String(d.id), label: d.nome }))
  }

  const discenteOptionsLoader = async () => {
    const items = await discentesService.list()
    return items.map((d: any) => ({ value: String(d.id), label: d.nome }))
  }

  const pesquisadorOptionsLoader = async () => {
    const items = await pesquisadoresService.list()
    return items.map((p) => ({ value: String(p.id), label: p.nome }))
  }

  /** Nome da pessoa da orientação: discente ou, no pós-doutorado, o pesquisador. */
  const nomeDaPessoa = (o: Orientacao): string =>
    discenteMap[String(o.discente_id ?? '')] ?? pesquisadorMap[String(o.pesquisador_id ?? '')] ?? ''

  const columns: ColumnDef<Orientacao>[] = [
    {
      key: 'tipo',
      label: 'Tipo',
      className: 'font-medium text-slate-900',
      render: (o) =>
        o.tipo ? (
          <Badge
            variant="secondary"
            className={`border-0 font-medium whitespace-nowrap ${classeBadgeTipoOrientacao(o.tipo)}`}
          >
            {o.tipo}
          </Badge>
        ) : (
          <Traco />
        ),
    },
    {
      key: 'docente_id',
      label: 'Docente',
      render: (o) => docenteMap[String(o.docente_id ?? '')] ?? '-',
    },
    {
      key: 'flag_orientador_principal',
      label: 'Papel',
      render: (o) => {
        const papel = papelDaOrientacao(o, discentesLista)
        return (
          <Badge
            variant="secondary"
            className={`border-0 font-medium whitespace-nowrap ${
              papel === 'coorientador'
                ? 'bg-amber-50 text-amber-700'
                : papel === 'supervisor'
                  ? 'bg-teal-50 text-teal-700'
                  : 'bg-indigo-50 text-indigo-700'
            }`}
          >
            {ROTULO_PAPEL[papel]}
          </Badge>
        )
      },
    },
    {
      key: 'discente_id',
      label: 'Discente / Pesquisador',
      render: (o) => nomeDaPessoa(o) || '-',
    },
    {
      key: 'inicio',
      label: 'Início',
      render: (o) => {
        const inicio = formatarDataOrientacao(o.inicio)
        return inicio ? <span>{inicio}</span> : <Traco />
      },
    },
    {
      key: 'fim',
      label: 'Término',
      render: (o) => {
        const fim = formatarDataOrientacao(o.fim)
        return fim ? <span>{fim}</span> : <Traco />
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (o) => {
        if (semDatasDefinidas(o) && !o.cancelado && o.status !== 'cancelado') return <Traco />
        const statusEfetivo =
          o.status_efetivo ||
          calcularStatusEfetivoOrientacao({
            status: o.status,
            fim: o.fim,
            cancelado: o.cancelado,
          })
        return (
          <Badge
            variant="secondary"
            className={`border-0 font-medium ${statusColors[statusEfetivo] ?? statusColors.em_andamento}`}
          >
            {statusLabels[statusEfetivo] ?? statusEfetivo}
          </Badge>
        )
      },
    },
  ]

  const fields: FieldDef[] = [
    {
      key: 'tipo',
      label: 'Tipo de Orientação / Nível',
      type: 'select',
      required: true,
      options: OPCOES_TIPO_ORIENTACAO,
      // Mestrado e doutorado sugerem o término (24 e 48 meses), sem sobrescrever o que foi digitado
      // D-55: pós-doutorado fixa o papel Supervisor e pede um pesquisador; sair dele volta ao padrão
      onValueChangeWithFormData: (valor, formAtual) =>
        aplicarSugestaoTermino(formAtual, {
          ...formAtual,
          tipo: valor,
          papel_orientacao: papelAoMudarTipo(valor, formAtual.papel_orientacao),
        }),
    },
    {
      key: 'docente_id',
      label: 'Docente',
      type: 'select',
      required: true,
      optionsLoader: docenteOptionsLoader,
      helperText: 'Docente que orienta, coorienta ou, no pós-doutorado, supervisiona',
    },
    {
      key: 'papel_orientacao',
      label: 'Papel do docente',
      type: 'select',
      required: true,
      opcoesDoForm: (f) => opcoesDePapel(f.tipo),
      helperText:
        'Coorientação não conta nos indicadores. O orientador principal do discente é definido na aba Discentes; se ele já tem outro orientador, o docente entra como coorientador. No pós-doutorado o papel é sempre Supervisor',
    },
    {
      key: 'discente_id',
      label: 'Discente Orientando',
      type: 'select',
      required: true,
      visivelQuando: (f) => !ehTipoPosDoutorado(f.tipo),
      optionsLoader: discenteOptionsLoader,
      helperText: 'Selecione o discente orientando',
      // O início da orientação vem do mês e ano de ingresso do discente (pode ser alterado depois)
      onValueChangeWithFormData: (valor, formAtual) =>
        aplicarSugestaoTermino(
          formAtual,
          aplicarDiscenteNoForm(formAtual, valor, discenteIngressoMap),
        ),
    },
    {
      key: 'pesquisador_id',
      label: 'Pesquisador Supervisionado',
      type: 'select',
      required: true,
      visivelQuando: (f) => ehTipoPosDoutorado(f.tipo),
      optionsLoader: pesquisadorOptionsLoader,
      helperText: 'Pós-doutorando cadastrado na página Pesquisadores',
      onValueChangeWithFormData: (valor, formAtual) =>
        aplicarSugestaoTermino(formAtual, {
          ...formAtual,
          pesquisador_id: valor,
          ...(pesquisadorIngressoMap[String(valor)]
            ? { inicio: pesquisadorIngressoMap[String(valor)] }
            : {}),
        }),
    },
    {
      key: 'inicio',
      label: 'Início (mês/ano)',
      type: 'month',
      required: true,
      placeholder: 'Selecione mês e ano de início...',
      helperText:
        'Vem do ingresso do discente escolhido. No mestrado e no doutorado, mudar o ingresso na aba Discentes atualiza este campo (D-46)',
      onValueChangeWithFormData: (valor, formAtual) =>
        aplicarSugestaoTermino(formAtual, { ...formAtual, inicio: valor }),
    },
    {
      key: 'fim',
      label: 'Término Previsto / Efetivo (mês/ano)',
      type: 'month',
      placeholder: 'Selecione mês e ano de término...',
      helperText:
        'Mestrado: 24 meses; doutorado: 48 (sugerido a partir do início). A orientação conclui no mês do término: para prorrogar, altere antes da data. Em branco = em andamento. No mestrado e no doutorado, a conclusão cadastrada na aba Discentes atualiza este campo (D-46)',
    },
    {
      key: 'titulo_trabalho',
      label: 'Título da Dissertação ou Tese (TCC)',
      type: 'textarea',
      rows: 2,
      placeholder: 'Título do trabalho de conclusão do discente...',
      helperText:
        'Dissertação (mestrado) ou tese (doutorado); a produção do discente fica ligada a ele',
    },
    campoLinhaVinculada(),
    campoProjetoVinculadoDoDocente(['docente_id']),
    {
      key: 'cancelado',
      label: 'Cancelado',
      type: 'switch',
      customRender: ({ formData, setFormData }) => {
        // Deriva o status efetivo do formulário
        const statusEfetivo = calcularStatusEfetivoOrientacao({
          status: formData.status,
          fim: formData.fim,
          cancelado: formData.cancelado === true,
        })

        // Quando o status efetivo do registro for concluido, o switcher NÃO é exibido
        // (não faz sentido cancelar o que já concluiu)
        if (statusEfetivo === 'concluido') {
          return null
        }

        const isCancelado = Boolean(formData.cancelado)

        return (
          <div className="flex items-center justify-between border border-slate-200 rounded-lg p-3 bg-white">
            <div className="space-y-0.5">
              <Label
                htmlFor="cancelado"
                className="cursor-pointer text-sm font-medium text-slate-800"
              >
                Cancelado
              </Label>
              <p className="text-xs text-slate-500">
                Marque se a orientação foi interrompida ou cancelada
              </p>
            </div>
            <Switch
              id="cancelado"
              checked={isCancelado}
              onCheckedChange={(checked) => {
                setFormData((prev) => ({
                  ...prev,
                  cancelado: checked,
                }))
              }}
            />
          </div>
        )
      },
    },
    {
      key: 'link_comprovacao',
      label: 'Link de Comprovação',
      type: 'url',
      placeholder: 'https://...',
      helperText: 'Termo de compromisso ou portaria de orientação',
    },
    { key: 'observacoes', label: 'Observações', type: 'textarea', rows: 2 },
  ]

  return (
    <>
      <CrudPage
        title="Orientações"
        icon={<BookUser className="h-6 w-6 text-primary shrink-0" />}
        description="Gerencie as orientações de discentes pelos docentes."
        service={service}
        columns={columns}
        fields={fields}
        emptyForm={formularioVazio}
        searchKey="tipo"
        prepararFormularioEdicao={(o) => {
          // D-52: o papel mostrado é o que os indicadores contam (D-19), não só a flag gravada
          const papel = papelDaOrientacao(o, discentesLista)
          return { ...o, papel_orientacao: papel, papel_inicial: papel }
        }}
        transformSubmitData={(data) => {
          // Envia cancelado (boolean) + datas, nunca um status escolhido pelo usuário.
          // O trigger no backend (ou aplicação do backend) deriva o status definitivo.
          const canceladoBool = Boolean(data.cancelado)
          const { status: _ignorado, ...rest } = data
          return {
            ...rest,
            cancelado: canceladoBool,
          }
        }}
        customFilterItem={(o, termo, normalizar) => {
          const docNome = o.docente_id ? docenteMap[String(o.docente_id)] : ''
          const discNome = nomeDaPessoa(o)
          const stEfetivo =
            o.status_efetivo ||
            calcularStatusEfetivoOrientacao({
              status: o.status,
              fim: o.fim,
              cancelado: o.cancelado,
            })
          const labelSt = statusLabels[stEfetivo] ?? ''
          return (
            normalizar(docNome).includes(termo) ||
            normalizar(discNome).includes(termo) ||
            normalizar(o.tipo).includes(termo) ||
            normalizar(o.status).includes(termo) ||
            normalizar(stEfetivo).includes(termo) ||
            normalizar(labelSt).includes(termo)
          )
        }}
        entityName="Orientação"
        tableName="orientacoes"
        printModule="orientacoes"
        renderCustomActions={(item, { openEdit, openDelete, canEditItem, canDeleteItem }) => (
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDetalhe(item)}
              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
              title="Ver TCC e produção do discente"
              aria-label="Ver TCC e produção do discente"
            >
              <Eye className="h-4 w-4 text-emerald-600" />
            </Button>
            {canEditItem && (
              <Button
                variant="ghost"
                size="icon"
                onClick={openEdit}
                className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10 shrink-0"
                title="Editar Orientação"
              >
                <Edit className="h-4 w-4 text-primary" />
              </Button>
            )}
            {canDeleteItem && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50 shrink-0"
                onClick={openDelete}
                title="Excluir Orientação"
              >
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            )}
          </div>
        )}
        filtroExtra={filtroExtra}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <FiltroSegmentado<FiltroTipoOrientacao>
              rotulo="Tipo"
              valor={filtroTipo}
              opcoes={OPCOES_FILTRO_TIPO_ORIENTACAO}
              onChange={setFiltroTipo}
            />
            <FiltroSegmentado<FiltroSituacao>
              rotulo="Situação"
              valor={filtroSituacao}
              opcoes={OPCOES_FILTRO_SITUACAO}
              onChange={setFiltroSituacao}
            />
          </div>
        }
      />
      <DetalhesOrientacaoDialog
        orientacao={detalhe}
        docenteNome={detalhe ? docenteMap[String(detalhe.docente_id ?? '')] : undefined}
        discenteNome={detalhe ? nomeDaPessoa(detalhe) || undefined : undefined}
        projetoTitulo={detalhe?.projeto_id ? projetoMap[String(detalhe.projeto_id)] : undefined}
        linhaNome={
          detalhe?.linha_pesquisa_id ? linhaMap[String(detalhe.linha_pesquisa_id)] : undefined
        }
        onClose={() => setDetalhe(null)}
      />
    </>
  )
}

import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useCrudData } from '@/hooks/use-crud-data'
import { publicacoesService } from '@/services/publicacoes'
import { discentesService } from '@/services/discentes'
import { egressosService } from '@/services/egressos'
import { pesquisadoresService } from '@/services/pesquisadores'
import { separarCoautores } from '@/lib/publicacoes/coautoria-programa'
import { docentesService } from '@/services/docentes'
import { urlDoi } from '@/lib/publicacoes/doi'
import { coautoresProgramaService } from '@/services/coautores-programa'
import { publicacoesDocentesService } from '@/services/publicacoes-docentes'
import {
  publicacoesVisiveisAoDocente,
  docentesParaVincularAoSalvar,
} from '@/lib/publicacoes/visibilidade'
import { SeletorCoautoria } from '@/components/publicacoes/SeletorCoautoria'
import { SeletorDocentesAutores } from '@/components/publicacoes/SeletorDocentesAutores'
import { VincularAutoresDocentesDialog } from '@/components/publicacoes/VincularAutoresDocentesDialog'
import { SugerirQualisDialog } from '@/components/publicacoes/SugerirQualisDialog'
import { DocenteNome } from '@/components/docentes/DocenteNome'
import type {
  Publicacao,
  Discente,
  Egresso,
  Pesquisador,
  Docente,
  PublicacaoDocente,
  PublicacaoCoautorPrograma,
  EstratoQualis,
  TipoProducao,
  IndicacaoNivel,
  Qualis,
  ProjetoPesquisa,
} from '@/types/database'
import { qualisService } from '@/services/qualis'
import {
  projetosPesquisaService,
  listarParticipacoesProjetos,
  type ParticipacaoProjeto,
} from '@/services/projetos-pesquisa'
import { projetosParaVinculo } from '@/lib/projetos/visibilidade'
import { usePeriodo } from '@/hooks/use-periodo'
import { carregarOpcoesLinhas } from '@/components/crud/campos-extras'
import { OPCOES_TIPO_FATOR_IMPACTO, textoFatorImpacto } from '@/lib/vinculos/opcoes'
import { docenteAtribuidoValido, precisaAtribuicao } from '@/lib/publicacoes/atribuicao'
import {
  atualizarFatorImpacto,
  fatorImpactoParaFormulario,
  type TipoFatorImpacto,
} from '@/lib/vinculos/fator-impacto'
import { anoReferenciaDoPeriodo, rotuloPeriodo } from '@/lib/periodos/periodo'
import { useAuth } from '@/hooks/use-auth'
import { podeCriarNaTabela, podeEditarRegistro, podeExcluirRegistro } from '@/services/permissoes'
import { normalizarTituloAcademico } from '@/lib/normalizacao'
import { toTitleCase } from '@/lib/titleCase'
import { Badge } from '@/components/ui/badge'
import { registrarLog } from '@/services/logs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Search, Plus, Edit, Trash2, Printer, Sparkles, Award, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { TablePaginationFooter } from '@/components/crud/TablePaginationFooter'
import { FrameHorizontalScrollbar } from '@/components/crud/FrameHorizontalScrollbar'
import { cn } from '@/lib/utils'
import { visaoRestritaDoDocente } from '@/lib/usuarios/avaliador'

const emptyForm: Omit<Publicacao, 'id'> = {
  titulo: '',
  autores: '',
  periodico: '',
  ano: 2025,
  doi: '',
  justificativa: '',
  link_comprovacao: '',
  observacoes: '',
  fator_impacto_jcr: null,
  fator_impacto_tipo: null,
  docente_atribuido_id: null,
  fator_impacto_valor: null,
  fator_impacto_outro: '',
  projeto_id: null,
  linha_pesquisa_id: null,
  estrato_qualis: null,
  tipo_producao: null,
  indicacao_nivel: null,
  justificativa_indicacao: '',
}

function getQualisBadge(
  estrato?: EstratoQualis | null,
  origem?: string | null,
  justificativa?: string | null,
) {
  if (!estrato) {
    return (
      <Badge
        variant="outline"
        className="text-slate-400 bg-slate-50 border-slate-200 font-mono text-[11px]"
      >
        Sem estrato
      </Badge>
    )
  }

  const tooltipTitle = justificativa
    ? `${origem === 'sugerido_confirmado' ? 'Sugerido (OpenAlex/Scopus)' : 'Manual'}: ${justificativa}`
    : origem === 'sugerido_confirmado'
      ? 'Sugerido e confirmado via OpenAlex/Scopus'
      : 'Atribuído manualmente'

  let badgeElement: React.ReactNode
  switch (estrato) {
    case 'A1':
    case 'A2':
      badgeElement = (
        <Badge
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-[11px] gap-1 cursor-help"
          title={tooltipTitle}
        >
          {estrato}
          {origem === 'sugerido_confirmado' && <span className="text-[9px] opacity-80">★</span>}
        </Badge>
      )
      break
    case 'A3':
    case 'A4':
      badgeElement = (
        <Badge
          className="bg-blue-600 hover:bg-blue-700 text-white font-mono text-[11px] gap-1 cursor-help"
          title={tooltipTitle}
        >
          {estrato}
          {origem === 'sugerido_confirmado' && <span className="text-[9px] opacity-80">★</span>}
        </Badge>
      )
      break
    case 'B1':
      badgeElement = (
        <Badge
          className="bg-amber-500 hover:bg-amber-600 text-white font-mono text-[11px] gap-1 cursor-help"
          title={tooltipTitle}
        >
          {estrato}
          {origem === 'sugerido_confirmado' && <span className="text-[9px] opacity-80">★</span>}
        </Badge>
      )
      break
    default:
      badgeElement = (
        <Badge
          variant="outline"
          className="text-slate-600 font-mono text-[11px] cursor-help"
          title={tooltipTitle}
        >
          {estrato}
        </Badge>
      )
  }

  return badgeElement
}

export default function Publicacoes() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const destaqueParam = searchParams.get('destaque')

  const { profile } = useAuth()
  const { periodo, janelaLattes } = usePeriodo()
  // H-34: o campo de projeto mostra só os projetos dos autores (o docente não vê os demais)
  const [projetosTodos, setProjetosTodos] = useState<ProjetoPesquisa[]>([])
  const [participacoesProjetos, setParticipacoesProjetos] = useState<ParticipacaoProjeto[]>([])
  const [opcoesLinhas, setOpcoesLinhas] = useState<{ value: string; label: string }[]>([])
  useEffect(() => {
    projetosPesquisaService
      .list()
      .then(setProjetosTodos)
      .catch(() => setProjetosTodos([]))
    listarParticipacoesProjetos()
      .then(setParticipacoesProjetos)
      .catch(() => setParticipacoesProjetos([]))
    carregarOpcoesLinhas()
      .then(setOpcoesLinhas)
      .catch(() => setOpcoesLinhas([]))
  }, [])
  const ANO_INICIO = periodo.anoInicio
  const ANO_FIM = periodo.anoFim
  const rotuloQuadrienio = rotuloPeriodo(periodo)
  // Filtro de ano: do início da janela do Lattes (dados importados) ao fim do período ativo
  const anosFiltro = useMemo(() => {
    const inicio = Math.min(janelaLattes.anoInicio, ANO_INICIO)
    const fim = Math.max(janelaLattes.anoFim, ANO_FIM)
    const anos: number[] = []
    for (let a = fim; a >= inicio; a--) anos.push(a)
    return anos
  }, [janelaLattes.anoInicio, janelaLattes.anoFim, ANO_INICIO, ANO_FIM])
  const {
    data: todasPublicacoes,
    loading,
    create,
    update,
    remove,
  } = useCrudData(publicacoesService)
  const [searchTerm, setSearchTerm] = useState('')
  const [yearFilter, setYearFilter] = useState('all')
  const [qualisFilter, setQualisFilter] = useState('all')
  const [tipoProducaoFilter, setTipoProducaoFilter] = useState('all')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isVincularDocentesOpen, setIsVincularDocentesOpen] = useState(false)
  const [isSugerirQualisOpen, setIsSugerirQualisOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | string | null>(null)
  const [page, setPage] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const [formData, setFormData] = useState<Omit<Publicacao, 'id'>>(emptyForm)
  const [idParaExcluir, setIdParaExcluir] = useState<number | string | null>(null)
  const [destaqueId, setDestaqueId] = useState<string | null>(null)
  const jaProcessouDestaqueRef = useRef<string | null>(null)

  // Estratos Qualis vindos da tabela qualis
  const [qualisTabelaLista, setQualisTabelaLista] = useState<Qualis[]>([])

  // Discentes e Egressos para coautoria
  const [discentesLista, setDiscentesLista] = useState<Discente[]>([])
  const [egressosLista, setEgressosLista] = useState<Egresso[]>([])
  const [pesquisadoresLista, setPesquisadoresLista] = useState<Pesquisador[]>([])
  const [docentesLista, setDocentesLista] = useState<Docente[]>([])
  const [todosCoautores, setTodosCoautores] = useState<PublicacaoCoautorPrograma[]>([])
  const [todasPubsDocentes, setTodasPubsDocentes] = useState<PublicacaoDocente[]>([])

  // Estado dos docentes vinculados na edição atual da publicação
  const [docentesAutoresSelecionados, setDocentesAutoresSelecionados] = useState<number[]>([])

  const recarregarTudo = async () => {
    try {
      await Promise.all([publicacoesService.list(), carregarRelacionados()])
    } catch (err) {
      console.error('Erro ao recarregar dados de publicações:', err)
    }
  }

  const carregarRelacionados = async () => {
    try {
      const [disc, eg, docs, coaut, pubsDocs, qualisItens, pesqs] = await Promise.all([
        discentesService.list(),
        egressosService.list(),
        docentesService.list(),
        coautoresProgramaService.listarTodos(),
        publicacoesDocentesService.listarTodos(),
        qualisService.list(),
        // D-55: a lista de pesquisadores é só para escolher coautor; falhar aqui não derruba a tela
        pesquisadoresService.list().catch(() => [] as Pesquisador[]),
      ])
      setPesquisadoresLista(pesqs)
      setDiscentesLista(disc)
      setEgressosLista(eg)
      setDocentesLista(docs)
      setTodosCoautores(coaut)
      setTodasPubsDocentes(pubsDocs)
      setQualisTabelaLista(qualisItens)
    } catch (err) {
      console.error('Erro ao carregar dados para coautoria e docentes:', err)
    }
  }
  useEffect(() => {
    carregarRelacionados()
  }, [])

  const { role } = useAuth()
  const visaoRestrita = visaoRestritaDoDocente(role, profile?.avaliador)
  const isCapes = role === 'capes'
  const docenteIdLogado = profile?.docente_id
  const canCreate = podeCriarNaTabela(role, 'publicacoes', docenteIdLogado)
  const isStaff = role === 'suporte' || role === 'coordenador' || role === 'auxiliar'
  const isDocente = role === 'docente'
  const projetoAtualId = formData.projeto_id ? Number(formData.projeto_id) : null
  const opcoesProjetos = useMemo(
    () =>
      projetosParaVinculo(projetosTodos, {
        docentesIds: [docenteIdLogado, ...docentesAutoresSelecionados],
        participacoes: participacoesProjetos,
        projetoAtualId,
        restringir: isDocente,
      }).map((p) => ({
        value: String(p.id),
        label: p.titulo.length > 80 ? `${p.titulo.slice(0, 80)}…` : p.titulo,
      })),
    [
      projetosTodos,
      participacoesProjetos,
      docenteIdLogado,
      docentesAutoresSelecionados,
      projetoAtualId,
      isDocente,
    ],
  )
  const hasActionsColumn = !isCapes && (isStaff || isDocente)
  const PER_PAGE = 20

  // D-27: o docente só vê as publicações vinculadas a ele. As regras de limite (Nível 2 e 3) seguem
  // olhando `todasPublicacoes`, porque conferem também os coautores.
  const publicacoes = useMemo(
    () =>
      visaoRestrita
        ? publicacoesVisiveisAoDocente(todasPublicacoes, docenteIdLogado, todasPubsDocentes)
        : todasPublicacoes,
    [visaoRestrita, todasPublicacoes, docenteIdLogado, todasPubsDocentes],
  )

  const editingPub = editingId ? publicacoes.find((p) => p.id === editingId) : null
  const editingCtx = {
    publicacoesDocentesIds: editingId
      ? todasPubsDocentes.filter((pd) => pd.publicacao_id === editingId).map((pd) => pd.docente_id)
      : docentesAutoresSelecionados,
  }
  const canEditCurrent = editingId
    ? podeEditarRegistro(role, docenteIdLogado, 'publicacoes', editingPub, editingCtx)
    : canCreate

  const filtered = useMemo(() => {
    const termo = searchTerm
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()

    const normalizar = (txt?: string | null) =>
      (txt || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    return publicacoes.filter((p) => {
      if (yearFilter !== 'all' && p.ano.toString() !== yearFilter) return false
      if (qualisFilter !== 'all') {
        if (qualisFilter === 'nenhum' && p.estrato_qualis) return false
        if (qualisFilter !== 'nenhum' && p.estrato_qualis !== qualisFilter) return false
      }
      if (tipoProducaoFilter !== 'all') {
        if (tipoProducaoFilter === 'nenhum' && p.tipo_producao) return false
        if (tipoProducaoFilter !== 'nenhum' && p.tipo_producao !== tipoProducaoFilter) return false
      }

      if (!termo) return true

      const matchTitulo = normalizar(p.titulo).includes(termo)
      const matchAutores = normalizar(p.autores).includes(termo)
      const matchPeriodico = normalizar(p.periodico).includes(termo)
      const matchDoi = normalizar(p.doi).includes(termo)
      const matchAno = String(p.ano ?? '').includes(termo)
      const matchQualis = normalizar(p.estrato_qualis).includes(termo)

      return matchTitulo || matchAutores || matchPeriodico || matchDoi || matchAno || matchQualis
    })
  }, [publicacoes, searchTerm, yearFilter, qualisFilter, tipoProducaoFilter])
  const totalPages = Math.ceil(filtered.length / PER_PAGE)
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  // Tratamento do parâmetro ?destaque=<id> vindo de deep-link (ex: modal de docente)
  useEffect(() => {
    if (!destaqueParam || loading || publicacoes.length === 0) return
    if (jaProcessouDestaqueRef.current === destaqueParam) return

    const itemAlvo = publicacoes.find((item) => String(item.id) === String(destaqueParam))
    if (!itemAlvo) return

    jaProcessouDestaqueRef.current = destaqueParam

    // Limpa todos os filtros ativos para garantir que a publicação esteja visível
    setSearchTerm('')
    setYearFilter('all')
    setQualisFilter('all')
    setTipoProducaoFilter('all')

    // Localiza a posição do registro na lista completa
    const index = publicacoes.findIndex((item) => String(item.id) === String(destaqueParam))
    const paginaAlvo = Math.floor(index / PER_PAGE) + 1

    setPage(paginaAlvo)
    setDestaqueId(String(itemAlvo.id))

    // Limpa o parâmetro da URL imediatamente para evitar re-disparo no refresh
    const novosParams = new URLSearchParams(searchParams)
    novosParams.delete('destaque')
    setSearchParams(novosParams, { replace: true })

    // Timer para remover a classe de destaque após ~3 segundos
    const timer = setTimeout(() => {
      setDestaqueId(null)
    }, 3200)

    return () => clearTimeout(timer)
  }, [destaqueParam, loading, publicacoes, searchParams, setSearchParams])

  // Rola a tabela para posicionar a linha no topo (abaixo do cabeçalho fixo)
  useEffect(() => {
    if (!destaqueId) return

    let cancelado = false
    const scrollParaLinha = () => {
      if (cancelado) return
      const container = tableContainerRef.current
      if (!container) return
      const linha = container.querySelector<HTMLElement>(`[data-item-id="${destaqueId}"]`)
      if (!linha) return

      const topoLinha = linha.offsetTop
      const headerHeight =
        container.querySelector<HTMLElement>('thead')?.getBoundingClientRect().height ?? 40

      const scrollDestino = Math.max(0, topoLinha - headerHeight)
      container.scrollTo({ top: scrollDestino, behavior: 'smooth' })
    }

    const t1 = setTimeout(scrollParaLinha, 60)
    const t2 = setTimeout(scrollParaLinha, 200)

    return () => {
      cancelado = true
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [destaqueId, page])

  const handleOpen = async (pub?: Publicacao) => {
    setEditingId(pub?.id ?? null)
    setFormData(
      pub
        ? fatorImpactoParaFormulario(pub)
        : { ...emptyForm, ano: anoReferenciaDoPeriodo(periodo) },
    )
    if (pub?.id) {
      const vinculados = todasPubsDocentes
        .filter((pd) => pd.publicacao_id === pub.id)
        .map((pd) => pd.docente_id)
      setDocentesAutoresSelecionados(vinculados)
    } else {
      setDocentesAutoresSelecionados([])
    }
    setIsDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    if (formData.link_comprovacao) {
      try {
        new URL(formData.link_comprovacao)
      } catch {
        toast.error('Link de comprovação inválido. Use uma URL válida (ex: https://...).')
        setSubmitting(false)
        return
      }
    }

    // Validação de Justificativa obrigatória para Níveis 2 e 3
    if (
      (formData.indicacao_nivel === 2 || formData.indicacao_nivel === 3) &&
      (!formData.justificativa_indicacao || formData.justificativa_indicacao.trim() === '')
    ) {
      toast.error('A justificativa da indicação é obrigatória para os Níveis 2 e 3.')
      setSubmitting(false)
      return
    }

    // Regra da Ficha CAPES:
    // Máximo de 4 publicações com indicacao_nivel=2 por docente no período de avaliação ativo.
    // Considera publicacoes_docentes (docentesAutoresSelecionados na edição atual).
    if (formData.indicacao_nivel === 2 && formData.ano >= ANO_INICIO && formData.ano <= ANO_FIM) {
      // Para cada docente vinculado a esta publicação, checar quantas já indicou nível 2 no quadriênio
      for (const docenteId of docentesAutoresSelecionados) {
        // Encontra todas as publicações deste docente no quadriênio com indicacao_nivel=2
        const pubsDocenteNoQuadrienio = todasPubsDocentes
          .filter((pd) => pd.docente_id === docenteId && pd.publicacao_id !== editingId)
          .map((pd) => todasPublicacoes.find((p) => p.id === pd.publicacao_id))
          .filter(
            (p): p is Publicacao =>
              Boolean(p) && p.ano >= ANO_INICIO && p.ano <= ANO_FIM && p.indicacao_nivel === 2,
          )

        if (pubsDocenteNoQuadrienio.length >= 4) {
          const doc = docentesLista.find((d) => d.id === docenteId)
          const nomeDoc = doc?.nome || `Docente ID ${docenteId}`
          toast.error(
            `Limite excedido: o docente "${nomeDoc}" já possui 4 publicações indicadas no Nível 2 para o período ${rotuloQuadrienio}. O sistema bloqueia a 5ª indicação.`,
          )
          setSubmitting(false)
          return
        }
      }
    }

    // Aviso não-bloqueante para Nível 3: até 5 produções indicadas no quadriênio pelo Programa
    if (formData.indicacao_nivel === 3 && formData.ano >= ANO_INICIO && formData.ano <= ANO_FIM) {
      const pubsNivel3Quadrienio = todasPublicacoes.filter(
        (p) =>
          p.id !== editingId && p.ano >= ANO_INICIO && p.ano <= ANO_FIM && p.indicacao_nivel === 3,
      )
      if (pubsNivel3Quadrienio.length >= 5) {
        toast.warning(
          `Aviso: O programa já possui ${pubsNivel3Quadrienio.length} publicações indicadas no Nível 3 no período ${rotuloQuadrienio} (recomendação CAPES: até 5).`,
        )
      }
    }

    const payload = {
      ...formData,
      titulo: normalizarTituloAcademico(formData.titulo),
      docente_atribuido_id: docenteAtribuidoValido(
        formData.docente_atribuido_id,
        docentesAutoresSelecionados,
      ),
      estrato_qualis: formData.estrato_qualis || null,
      tipo_producao: formData.tipo_producao || null,
      indicacao_nivel: formData.indicacao_nivel || null,
      justificativa_indicacao: formData.indicacao_nivel
        ? formData.justificativa_indicacao || ''
        : null,
      // Se definiu estrato manualmente no formulário, registra origem manual
      ...(formData.estrato_qualis ? { qualis_origem: 'manual' as const } : {}),
    }
    try {
      let savedPubId = editingId
      if (editingId) {
        await update(editingId, payload)
        toast.success('Publicação atualizada')
        registrarLog({
          acao: 'editar',
          entidade: 'publicacoes',
          entidade_id: editingId,
          detalhes: {
            titulo: payload.titulo,
            ano: payload.ano,
          },
        })
      } else {
        const criada = (await create(payload)) as any
        savedPubId = criada?.id
        toast.success('Publicação registrada')
        if (criada && criada.id) {
          setEditingId(criada.id)
        }
        registrarLog({
          acao: 'criar',
          entidade: 'publicacoes',
          detalhes: {
            titulo: payload.titulo,
            ano: payload.ano,
          },
        })
      }

      // Sincroniza docentes autores vinculados (idempotente)
      if (savedPubId) {
        await publicacoesDocentesService.sincronizarDocentes(
          savedPubId,
          docentesParaVincularAoSalvar(role, docenteIdLogado, docentesAutoresSelecionados),
        )
      }

      await carregarRelacionados()
      setIsDialogOpen(false)
    } catch {
      toast.error('Erro ao salvar')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number | string) => {
    try {
      await remove(id)
      toast.success('Publicação removida com sucesso')
      registrarLog({
        acao: 'excluir',
        entidade: 'publicacoes',
        entidade_id: id,
        detalhes: {
          resumo: `Exclusão de publicação ID ${id}`,
        },
      })
    } catch {
      toast.error('Erro ao remover')
    } finally {
      setIdParaExcluir(null)
    }
  }

  return (
    <div className="flex flex-col md:h-[calc(100vh-4rem-3rem)] min-h-0 animate-fade-in gap-3 md:gap-4">
      {/* Header em DUAS linhas estruturadas */}
      <div className="shrink-0 flex flex-col gap-3">
        {/* Linha 1: Ícone + Título e os botões de ação (Sugerir Qualis, Vincular Docentes, Nova Publicação) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <FileText className="h-6 w-6 text-primary shrink-0" />
              <span>Publicações</span>
            </h1>
            {isStaff && (
              <div className="flex items-center gap-2.5 flex-wrap">
                <Button
                  variant="outline"
                  onClick={() => setIsSugerirQualisOpen(true)}
                  className="gap-2 shrink-0 bg-white h-9 border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                  title="Sugerir Qualis automaticamente com base no OpenAlex e Scopus (Etapa D2)"
                >
                  <Award className="h-4 w-4 text-emerald-600" />
                  <span>Sugerir Qualis</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsVincularDocentesOpen(true)}
                  className="gap-2 shrink-0 bg-white h-9 border-blue-300 text-blue-700 hover:bg-blue-50 hover:text-blue-800"
                  title="Vínculo Automático Autor → Docente (Etapa D1)"
                >
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  <span>Vincular Docentes</span>
                </Button>
              </div>
            )}
          </div>
          {canCreate && (
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => handleOpen()} className="gap-2 h-9 ml-auto shrink-0">
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Nova Publicação</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-[580px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
                <DialogHeader className="p-6 pb-4 border-b border-slate-100 dark:border-neutral-800 shrink-0 pr-12">
                  <DialogTitle className="text-primary font-bold text-xl text-left">
                    {editingId ? 'Editar' : 'Registrar'} Publicação
                  </DialogTitle>
                </DialogHeader>
                <form
                  onSubmit={handleSubmit}
                  className="flex flex-col flex-1 min-h-0 overflow-hidden"
                >
                  <div className="flex-1 overflow-y-auto p-6 space-y-4 min-h-0">
                    <div className="space-y-2">
                      <Label htmlFor="pub-titulo">
                        Título do Artigo <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="pub-titulo"
                        placeholder="Título completo do artigo científico..."
                        value={formData.titulo}
                        onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                        required
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="pub-autores">
                        Autores <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        id="pub-autores"
                        placeholder="Ex: Silva, J. A.; Mendes, R. C.; Santos, L. M."
                        value={formData.autores}
                        onChange={(e) => setFormData({ ...formData, autores: e.target.value })}
                        required
                        className="bg-white"
                      />
                      <p className="text-xs text-slate-500">
                        Identifique claramente os docentes e discentes do programa
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="pub-periodico">
                          Periódico / Revista <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="pub-periodico"
                          placeholder="Ex: Journal of Materials Chemistry A"
                          value={formData.periodico}
                          onChange={(e) => setFormData({ ...formData, periodico: e.target.value })}
                          required
                          className="bg-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="pub-ano">
                          Ano de Publicação <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="pub-ano"
                          type="number"
                          min="2015"
                          max="2035"
                          value={formData.ano}
                          onChange={(e) =>
                            setFormData({ ...formData, ano: Number(e.target.value) })
                          }
                          required
                          className="bg-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="pub-doi">DOI</Label>
                        <Input
                          id="pub-doi"
                          placeholder="10.1016/j.jmatchem.2025.01.001"
                          value={formData.doi}
                          onChange={(e) => setFormData({ ...formData, doi: e.target.value })}
                          className="bg-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="pub-fi-tipo">Fator de Impacto</Label>
                        <div className="flex gap-2">
                          <Select
                            value={formData.fator_impacto_tipo || 'nenhum'}
                            onValueChange={(val) =>
                              setFormData(
                                atualizarFatorImpacto(formData, {
                                  tipo: val === 'nenhum' ? null : (val as TipoFatorImpacto),
                                }),
                              )
                            }
                          >
                            <SelectTrigger id="pub-fi-tipo" className="bg-white w-[120px] shrink-0">
                              <SelectValue placeholder="Tipo" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="nenhum">Nenhum</SelectItem>
                              {OPCOES_TIPO_FATOR_IMPACTO.map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                  {o.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input
                            id="pub-fi-valor"
                            aria-label="Valor do fator de impacto"
                            type="number"
                            step="0.001"
                            min="0"
                            max="999.999"
                            placeholder="Ex: 3.850"
                            disabled={!formData.fator_impacto_tipo}
                            value={
                              formData.fator_impacto_valor !== null &&
                              formData.fator_impacto_valor !== undefined
                                ? formData.fator_impacto_valor
                                : ''
                            }
                            onChange={(e) => {
                              const val = e.target.value === '' ? null : parseFloat(e.target.value)
                              setFormData(
                                atualizarFatorImpacto(formData, {
                                  valor: val !== null && !isNaN(val) ? val : null,
                                }),
                              )
                            }}
                            className="bg-white"
                          />
                        </div>
                        {formData.fator_impacto_tipo === 'OUTRO' && (
                          <Input
                            aria-label="Nome do indicador de impacto"
                            placeholder="Nome do indicador (ex.: CiteScore, SJR)"
                            value={formData.fator_impacto_outro || ''}
                            onChange={(e) =>
                              setFormData(
                                atualizarFatorImpacto(formData, { outro: e.target.value }),
                              )
                            }
                            className="bg-white"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="pub-projeto">Projeto de pesquisa vinculado</Label>
                        <Select
                          value={formData.projeto_id ? String(formData.projeto_id) : 'sem_vinculo'}
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              projeto_id: val === 'sem_vinculo' ? null : Number(val),
                            })
                          }
                        >
                          <SelectTrigger id="pub-projeto" className="bg-white">
                            <SelectValue placeholder="Selecione o projeto..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem_vinculo">— Sem vínculo —</SelectItem>
                            {opcoesProjetos
                              .filter((o) => o.value !== '')
                              .map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                  {o.label}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="pub-linha">Linha de pesquisa vinculada</Label>
                        <Select
                          value={
                            formData.linha_pesquisa_id
                              ? String(formData.linha_pesquisa_id)
                              : 'sem_vinculo'
                          }
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              linha_pesquisa_id: val === 'sem_vinculo' ? null : Number(val),
                            })
                          }
                        >
                          <SelectTrigger id="pub-linha" className="bg-white">
                            <SelectValue placeholder="Selecione a linha..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem_vinculo">— Sem vínculo —</SelectItem>
                            {opcoesLinhas
                              .filter((o) => o.value !== '')
                              .map((o) => (
                                <SelectItem key={o.value} value={o.value}>
                                  {o.label}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Campos Ficha CAPES (Etapa Q1): Qualis, Tipo de Produção, Indicação */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-3 bg-slate-50/80 rounded-lg border border-slate-200">
                      <div className="space-y-2">
                        <Label htmlFor="pub-estrato-qualis">Estrato Qualis</Label>
                        <Select
                          value={formData.estrato_qualis || 'sem_estrato'}
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              estrato_qualis: val === 'sem_estrato' ? null : (val as EstratoQualis),
                            })
                          }
                        >
                          <SelectTrigger id="pub-estrato-qualis" className="bg-white">
                            <SelectValue placeholder="Selecione o estrato" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem_estrato">Sem estrato</SelectItem>
                            {/* Opção extra caso o valor já salvo na publicação não exista no catálogo atual (evita perda de dados) */}
                            {formData.estrato_qualis &&
                              !qualisTabelaLista.some(
                                (q) =>
                                  q.estrato.toUpperCase() ===
                                  formData.estrato_qualis?.toUpperCase(),
                              ) && (
                                <SelectItem value={formData.estrato_qualis}>
                                  {formData.estrato_qualis} (salvo anteriormente)
                                </SelectItem>
                              )}
                            {qualisTabelaLista.length > 0 ? (
                              qualisTabelaLista.map((q) => (
                                <SelectItem key={q.id} value={q.estrato}>
                                  {q.estrato} - {q.nome}
                                </SelectItem>
                              ))
                            ) : (
                              <>
                                <SelectItem value="A1">A1</SelectItem>
                                <SelectItem value="A2">A2</SelectItem>
                                <SelectItem value="A3">A3</SelectItem>
                                <SelectItem value="A4">A4</SelectItem>
                                <SelectItem value="B1">B1</SelectItem>
                                <SelectItem value="B2">B2</SelectItem>
                                <SelectItem value="B3">B3</SelectItem>
                                <SelectItem value="B4">B4</SelectItem>
                                <SelectItem value="C">C</SelectItem>
                              </>
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pub-tipo-producao">Tipo de Produção</Label>
                        <Select
                          value={formData.tipo_producao || 'vazio'}
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              tipo_producao: val === 'vazio' ? null : (val as TipoProducao),
                            })
                          }
                        >
                          <SelectTrigger id="pub-tipo-producao" className="bg-white">
                            <SelectValue placeholder="Selecione o tipo" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="vazio">(vazio)</SelectItem>
                            <SelectItem value="Artigo em periódico">Artigo em periódico</SelectItem>
                            <SelectItem value="Trabalho em anais">Trabalho em anais</SelectItem>
                            <SelectItem value="Capítulo">Capítulo</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="pub-indicacao-nivel">Indicação (nível)</Label>
                        <Select
                          value={
                            formData.indicacao_nivel !== null &&
                            formData.indicacao_nivel !== undefined
                              ? String(formData.indicacao_nivel)
                              : 'sem_indicacao'
                          }
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              indicacao_nivel:
                                val === 'sem_indicacao' ? null : (Number(val) as IndicacaoNivel),
                            })
                          }
                        >
                          <SelectTrigger id="pub-indicacao-nivel" className="bg-white">
                            <SelectValue placeholder="Selecione a indicação" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem_indicacao">Sem indicação</SelectItem>
                            <SelectItem value="2">Nível 2 (melhores do programa)</SelectItem>
                            <SelectItem value="3">Nível 3 (quadriênio)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Justificativa da indicação (obrigatória quando Nível 2 ou 3) */}
                    {(formData.indicacao_nivel === 2 || formData.indicacao_nivel === 3) && (
                      <div className="space-y-2 p-3 bg-blue-50/50 rounded-lg border border-blue-200">
                        <Label
                          htmlFor="pub-justificativa-indicacao"
                          className="text-blue-900 font-medium"
                        >
                          Justificativa da Indicação (Nível {formData.indicacao_nivel}){' '}
                          <span className="text-destructive">*</span>
                        </Label>
                        <Textarea
                          id="pub-justificativa-indicacao"
                          rows={3}
                          required
                          placeholder={
                            formData.indicacao_nivel === 2
                              ? 'Descreva a relevância desta produção entre as melhores do programa no quadriênio (máx. 4 por docente)...'
                              : 'Descreva a justificativa para indicação desta produção como destaque do quadriênio (até 5 do programa)...'
                          }
                          value={formData.justificativa_indicacao || ''}
                          onChange={(e) =>
                            setFormData({ ...formData, justificativa_indicacao: e.target.value })
                          }
                          className="bg-white"
                        />
                        <p className="text-xs text-blue-700">
                          {formData.indicacao_nivel === 2
                            ? 'Ficha CAPES 2.4.3: máximo de 4 produções com Nível 2 por docente no quadriênio.'
                            : 'Ficha CAPES 2.4.4: até 5 melhores produções científicas do Programa no quadriênio.'}
                        </p>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="pub-justificativa">
                        Justificativa de Impacto e Relevância
                      </Label>{' '}
                      <Textarea
                        id="pub-justificativa"
                        rows={3}
                        placeholder="Contribuição para o quadriênio CAPES, aderência às linhas de pesquisa, colaboração internacional..."
                        value={formData.justificativa}
                        onChange={(e) =>
                          setFormData({ ...formData, justificativa: e.target.value })
                        }
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="pub-link">Link de Comprovação / Acesso Aberto</Label>
                      <Input
                        id="pub-link"
                        type="url"
                        placeholder="https://doi.org/... ou https://sciencedirect.com/..."
                        value={formData.link_comprovacao}
                        onChange={(e) =>
                          setFormData({ ...formData, link_comprovacao: e.target.value })
                        }
                        className="bg-white"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="pub-obs">Observações</Label>
                      <Textarea
                        id="pub-obs"
                        rows={2}
                        placeholder="Quartis Qualis, número de citações, projetos associados..."
                        value={formData.observacoes}
                        onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                        className="bg-white"
                      />
                    </div>

                    {/* Seção de Docentes Autores do P²CEM */}
                    <div className="pt-2">
                      <SeletorDocentesAutores
                        autoresTexto={formData.autores}
                        docentes={docentesLista}
                        docentesSelecionadosIds={docentesAutoresSelecionados}
                        onChangeDocentesIds={setDocentesAutoresSelecionados}
                        canEdit={canEditCurrent}
                      />
                    </div>

                    {/* §7º da IN 02/2026: com mais de um docente do programa, a publicação conta para um só */}
                    {precisaAtribuicao(docentesAutoresSelecionados) && (
                      <div
                        className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3"
                        data-testid="atribuicao-publicacao"
                      >
                        <Label htmlFor="pub-atribuido">
                          Docente a quem a publicação é atribuída (PDQ)
                        </Label>
                        <Select
                          value={
                            docenteAtribuidoValido(
                              formData.docente_atribuido_id,
                              docentesAutoresSelecionados,
                            )?.toString() ?? 'sem_indicacao'
                          }
                          onValueChange={(val) =>
                            setFormData({
                              ...formData,
                              docente_atribuido_id: val === 'sem_indicacao' ? null : Number(val),
                            })
                          }
                        >
                          <SelectTrigger id="pub-atribuido" className="bg-white">
                            <SelectValue placeholder="Selecione o docente..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sem_indicacao">
                              Sem indicação (vale o orientador do discente coautor)
                            </SelectItem>
                            {docentesLista
                              .filter((d) => docentesAutoresSelecionados.includes(d.id))
                              .map((d) => (
                                <SelectItem key={d.id} value={String(d.id)}>
                                  {d.nome}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[11px] text-slate-600">
                          Quando dois ou mais docentes do programa assinam a mesma publicação, só um
                          deles pode usá-la na avaliação de desempenho (IN 02/2026, art. 8º, §7º).
                        </p>
                      </div>
                    )}

                    {/* Seção de Coautoria com Orientandos/Egressos do P²CEM */}
                    <div className="pt-2">
                      <SeletorCoautoria
                        publicacaoId={editingId}
                        autoresTexto={formData.autores}
                        fatorImpactoJcr={formData.fator_impacto_jcr}
                        discentes={discentesLista}
                        egressos={egressosLista}
                        pesquisadores={pesquisadoresLista}
                        usuarioNome={profile?.name || profile?.email || 'Colegiado'}
                        canEdit={canEditCurrent}
                        onCoautoriaAtualizada={carregarRelacionados}
                        papelUsuario={role}
                        docenteIdUsuario={profile?.docente_id ?? null}
                        onAlunoCadastrado={carregarRelacionados}
                      />
                    </div>
                  </div>
                  <div className="border-t border-slate-200 dark:border-neutral-800 bg-slate-50/90 dark:bg-neutral-900/90 p-4 flex items-center justify-end gap-3 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsDialogOpen(false)}
                      className="bg-white hover:bg-slate-50 h-9 px-4 text-sm"
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={submitting} className="h-9 px-5 text-sm">
                      {submitting ? 'Salvando...' : 'Salvar Publicação'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Linha 2: Campos de busca e filtros ocupando toda a largura útil + botão Imprimir à direita */}
        <div className="w-full flex flex-wrap sm:flex-nowrap items-center gap-2.5">
          <Select
            value={yearFilter}
            onValueChange={(v) => {
              setYearFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full sm:w-[130px] shrink-0 bg-white">
              <SelectValue placeholder="Ano" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos Anos</SelectItem>
              {anosFiltro.map((a) => (
                <SelectItem key={a} value={String(a)}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={qualisFilter}
            onValueChange={(v) => {
              setQualisFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full sm:w-[140px] shrink-0 bg-white">
              <SelectValue placeholder="Qualis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos Qualis</SelectItem>
              {qualisTabelaLista.length > 0 ? (
                qualisTabelaLista.map((q) => (
                  <SelectItem key={q.id} value={q.estrato}>
                    {q.estrato}
                  </SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="A1">A1</SelectItem>
                  <SelectItem value="A2">A2</SelectItem>
                  <SelectItem value="A3">A3</SelectItem>
                  <SelectItem value="A4">A4</SelectItem>
                  <SelectItem value="B1">B1</SelectItem>
                  <SelectItem value="B2">B2</SelectItem>
                  <SelectItem value="B3">B3</SelectItem>
                  <SelectItem value="B4">B4</SelectItem>
                  <SelectItem value="C">C</SelectItem>
                </>
              )}
              <SelectItem value="nenhum">Sem estrato</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={tipoProducaoFilter}
            onValueChange={(v) => {
              setTipoProducaoFilter(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-full sm:w-[170px] shrink-0 bg-white">
              <SelectValue placeholder="Tipo de produção" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              <SelectItem value="Artigo em periódico">Artigo em periódico</SelectItem>
              <SelectItem value="Trabalho em anais">Trabalho em anais</SelectItem>
              <SelectItem value="Capítulo">Capítulo</SelectItem>
              <SelectItem value="nenhum">Sem tipo</SelectItem>
            </SelectContent>
          </Select>
          <div className="relative flex-1 min-w-[200px] w-full sm:w-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar por título ou autores..."
              className="pl-9 bg-white w-full"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <Button
            variant="outline"
            onClick={() => navigate('/imprimir/publicacoes')}
            className="inline-flex items-center justify-center gap-2 border-blue-300 bg-white hover:bg-blue-50 text-blue-700 h-9 px-3.5 text-sm font-medium shrink-0 cursor-pointer w-full sm:w-auto"
            title="Versão para Impressão"
          >
            <Printer className="h-4 w-4 text-blue-600 shrink-0" />
            <span>Imprimir</span>
          </Button>
        </div>
      </div>

      {/* Moldura estilo Supabase: contêiner flex-1 min-h-0 com tabela rolável e paginação colada na base */}
      <div className="flex flex-col flex-1 min-h-0 rounded-lg border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm overflow-hidden">
        {/* Contêiner da tabela: overflow-y-auto, overflow-x-auto com barra horizontal nativa oculta (substituída pela FrameHorizontalScrollbar) */}
        <div
          ref={tableContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto table-scroll-container"
        >
          <Table>
            <TableHeader className="bg-[#e9effc] dark:bg-neutral-900/90 sticky top-0 z-10 backdrop-blur-xs">
              <TableRow className="bg-[#e9effc] hover:bg-[#e9effc]">
                <TableHead className="w-[52%] min-w-[420px] font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Títulos
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Qualis
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Docentes Autores
                </TableHead>
                <TableHead className="min-w-[18rem] font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Periódico
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Ano
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Fator de Impacto
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Coautoria P²CEM
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  DOI
                </TableHead>
                <TableHead className="font-semibold text-left text-slate-700 bg-[#e9effc] whitespace-nowrap">
                  Justificativa
                </TableHead>
                {hasActionsColumn && (
                  <TableHead className="text-left font-semibold text-slate-700 bg-[#e9effc] whitespace-nowrap">
                    Ações
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>{' '}
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="h-14">
                    {Array.from({ length: 7 }).map((_, j) => (
                      <TableCell key={j} className="text-center py-3">
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : paginated.length > 0 ? (
                paginated.map((p) => {
                  const docentesVinculados = todasPubsDocentes
                    .filter((pd) => pd.publicacao_id === p.id)
                    .map((pd) => docentesLista.find((d) => d.id === pd.docente_id))
                    .filter(Boolean) as Docente[]

                  const estaDestaque = destaqueId !== null && String(p.id) === String(destaqueId)

                  return (
                    <TableRow
                      key={p.id}
                      data-item-id={String(p.id)}
                      className={cn(
                        'hover:bg-slate-50/50 transition-colors',
                        estaDestaque && 'linha-destacada-fade bg-amber-100/90 dark:bg-amber-950/60',
                      )}
                    >
                      <TableCell>
                        <div className="font-medium text-slate-900 mb-1 flex items-start gap-1.5 flex-wrap">
                          <span>{toTitleCase(p.titulo)}</span>
                          {p.indicacao_nivel && (
                            <Badge
                              variant="outline"
                              className={
                                p.indicacao_nivel === 2
                                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 text-[10px]'
                                  : 'border-purple-300 bg-purple-50 text-purple-700 text-[10px]'
                              }
                              title={
                                p.justificativa_indicacao
                                  ? `Justificativa: ${p.justificativa_indicacao}`
                                  : undefined
                              }
                            >
                              Nível {p.indicacao_nivel}
                            </Badge>
                          )}
                          {p.tipo_producao && (
                            <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {toTitleCase(p.tipo_producao)}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{toTitleCase(p.autores)}</div>
                      </TableCell>
                      <TableCell className="text-center">
                        {getQualisBadge(
                          p.estrato_qualis,
                          p.qualis_origem,
                          p.qualis_sugestao_justificativa,
                        )}
                      </TableCell>
                      <TableCell>
                        {docentesVinculados.length > 0 ? (
                          <div className="flex flex-col items-start gap-1">
                            {docentesVinculados.map((doc) => {
                              const exibicao = toTitleCase(doc.nome).trim()
                              return (
                                <Badge
                                  key={doc.id}
                                  variant={doc.status === false ? 'outline' : 'secondary'}
                                  className={`text-[10px] px-1.5 py-0 font-normal ${
                                    doc.status === false
                                      ? 'border-orange-300 bg-orange-50 text-orange-600 hover:bg-orange-100 font-medium'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                  title={
                                    doc.status === false
                                      ? `${toTitleCase(doc.nome)} (Inativo no programa)`
                                      : toTitleCase(doc.nome)
                                  }
                                >
                                  <DocenteNome
                                    nome={exibicao}
                                    status={doc.status}
                                    normalizar={false}
                                  />
                                </Badge>
                              )
                            })}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="min-w-[18rem] text-slate-700">
                        {/* No mínimo 3 linhas de altura, para o nome do periódico respirar */}
                        <div className="min-h-[3lh]">{toTitleCase(p.periodico)}</div>
                      </TableCell>
                      <TableCell className="font-medium">{p.ano}</TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-slate-800">
                        {textoFatorImpacto(p) || '—'}
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const coauts = todosCoautores.filter((c) => c.publicacao_id === p.id)
                          // D-55: pesquisador não confirma a coautoria do programa
                          const { doPrograma: confirmados, semCoautoria: semCoaut } =
                            separarCoautores(coauts)

                          if (confirmados.length > 0) {
                            return (
                              <Badge className="bg-emerald-600 text-white text-[11px] hover:bg-emerald-700">
                                Confirmada ({confirmados.length})
                              </Badge>
                            )
                          }
                          if (semCoaut) {
                            return (
                              <Badge
                                variant="outline"
                                className="text-slate-500 text-[11px] bg-slate-100"
                              >
                                Sem coautoria
                              </Badge>
                            )
                          }
                          const isJcr =
                            p.fator_impacto_jcr !== null &&
                            p.fator_impacto_jcr !== undefined &&
                            Number(p.fator_impacto_jcr) >= 1.0
                          return isJcr ? (
                            <Badge
                              variant="outline"
                              className="text-amber-700 border-amber-300 bg-amber-50 text-[11px]"
                            >
                              Pendente
                            </Badge>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )
                        })()}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {(() => {
                          const href = urlDoi(p.doi)
                          if (!href) return p.doi || '—'
                          return (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                              title={`Abrir ${href}`}
                            >
                              {p.doi}
                            </a>
                          )
                        })()}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        {p.justificativa?.trim() ? (
                          <span className="line-clamp-2" title={p.justificativa}>
                            {p.justificativa}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </TableCell>
                      {hasActionsColumn && (
                        <TableCell className="text-center">
                          {(() => {
                            const idsDocentesPub = todasPubsDocentes
                              .filter((pd) => pd.publicacao_id === p.id)
                              .map((pd) => pd.docente_id)
                            const ctx = { publicacoesDocentesIds: idsDocentesPub }
                            const canEditThisPub = podeEditarRegistro(
                              role,
                              docenteIdLogado,
                              'publicacoes',
                              p,
                              ctx,
                            )
                            const canDeleteThisPub = podeExcluirRegistro(
                              role,
                              docenteIdLogado,
                              'publicacoes',
                              p,
                              ctx,
                            )

                            return (
                              <div className="flex items-center justify-center gap-2">
                                {canEditThisPub && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleOpen(p)}
                                    className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10 shrink-0"
                                    title="Editar"
                                  >
                                    <Edit className="h-4 w-4 text-primary" />
                                  </Button>
                                )}
                                {canDeleteThisPub && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50 shrink-0"
                                    onClick={() => setIdParaExcluir(p.id)}
                                    title="Excluir"
                                  >
                                    <Trash2 className="h-4 w-4 text-red-600" />
                                  </Button>
                                )}
                              </div>
                            )
                          })()}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={hasActionsColumn ? 9 : 8}
                    className="h-32 text-center text-slate-500"
                  >
                    Nenhuma publicação encontrada.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <FrameHorizontalScrollbar targetRef={tableContainerRef} />
        <TablePaginationFooter
          page={page}
          totalPages={totalPages}
          onPageChange={setPage}
          targetRef={tableContainerRef}
          totalItems={filtered.length}
        />
      </div>

      {/* Modal de confirmação antes de excluir publicação */}
      <AlertDialog
        open={idParaExcluir !== null}
        onOpenChange={(open) => {
          if (!open) setIdParaExcluir(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão de Publicação</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza de que deseja remover esta publicação? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (idParaExcluir !== null) {
                  handleDelete(idParaExcluir)
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Sim, excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Diálogo de Sugestão Automática de Estrato Qualis (Etapa D2) */}
      <SugerirQualisDialog
        open={isSugerirQualisOpen}
        onOpenChange={(aberto) => {
          setIsSugerirQualisOpen(aberto)
          if (!aberto) {
            recarregarTudo()
          }
        }}
        onSucesso={() => {
          window.location.reload()
        }}
      />

      {/* Diálogo de Vínculo Automático Autor -> Docente (Etapa D1) */}
      <VincularAutoresDocentesDialog
        open={isVincularDocentesOpen}
        onOpenChange={setIsVincularDocentesOpen}
        onSucesso={() => {
          carregarRelacionados()
        }}
        usuarioNome={profile?.name || profile?.email || 'Colegiado'}
      />
    </div>
  )
}

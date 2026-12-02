import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { exibirMesAno, normalizarMesAno } from '@/lib/datas/mes-ano'
import { useAuth } from '@/hooks/use-auth'
import { CrudPage } from '@/components/crud/CrudPage'
import { aplicarSugestaoConclusao } from '@/lib/discentes/previsao'
import { FiltroSegmentado } from '@/components/FiltroSegmentado'
import {
  itemDoCurso,
  discenteNaSituacao,
  OPCOES_FILTRO_CURSO_DISCENTE,
  OPCOES_FILTRO_SITUACAO_DISCENTE,
  type FiltroCurso,
  type FiltroSituacaoDiscente,
} from '@/lib/filtros/segmentos'
import {
  PeriodoFiltro,
  PERIODO_FILTRO_VAZIO,
  filtroDoValor,
  type ValorPeriodoFiltro,
} from '@/components/PeriodoFiltro'
import { discenteNoPeriodo } from '@/lib/periodos/filtro'
import type { ColumnDef, FieldDef } from '@/components/crud/types'
import { discentesService } from '@/services/discentes'
import { docentesService } from '@/services/docentes'
import { projetosPesquisaService } from '@/services/projetos-pesquisa'
import { supabase } from '@/lib/supabase/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Eye,
  Edit,
  Trash2,
  Upload,
  Loader2,
  FileCode,
  FileArchive,
  Info,
  CheckCircle2,
  Users,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from 'sonner'
import type { Discente, Docente, ProjetoPesquisa } from '@/types/database'
import { formatarCpf } from '@/lib/utils'
import { normalizarNomePessoa } from '@/lib/normalizacao'
import { DocenteNome } from '@/components/docentes/DocenteNome'
import { VisualizarDiscenteDialog } from '@/components/discentes/VisualizarDiscenteDialog'
import { AcoesVinculoOrientacao } from '@/components/discentes/AcoesVinculoOrientacao'
import { assumirOrientacao, sincronizarTrocaDeOrientador } from '@/services/vinculos-orientacao'
import type { ResultadoVinculo } from '@/services/vinculos-orientacao'
import { registrarLog } from '@/services/logs'
import { discentesVisiveisAoDocente } from '@/lib/discentes/visibilidade'
import { opcoesDeOrientador, aplicarOrientadorSelecionado } from '@/lib/discentes/orientador-form'
import {
  statusEfetivoDiscente,
  rotuloStatusDiscente,
  aplicarConclusaoNoForm,
  prepararDiscenteParaGravar,
  conclusaoParaExibicao,
} from '@/lib/discentes/status'
import { readLattesFiles } from '@/lib/lattes/readFiles'

const emptyForm = {
  nome: '',
  cpf: '',
  data_ingresso: '',
  status: 'em_andamento',
  link_lattes: '',
  link_comprovacao: '',
  observacoes: '',
  orientador: '',
  ano_conclusao: '',
  data_conclusao: '',
  tipo_curso: 'Mestrado',
  projeto_id: '',
  docente_orientador_id: '',
}

const statusColors: Record<string, string> = {
  em_andamento: 'bg-emerald-50 text-emerald-700',
  titulado: 'bg-blue-50 text-blue-700',
  desligado: 'bg-red-50 text-red-700',
}

export default function Discentes() {
  const [periodoFiltro, setPeriodoFiltro] = useState<ValorPeriodoFiltro>(PERIODO_FILTRO_VAZIO)
  const filtroPeriodo = useMemo(() => filtroDoValor(periodoFiltro), [periodoFiltro])
  const [filtroCurso, setFiltroCurso] = useState<FiltroCurso>('todos')
  const [filtroSituacao, setFiltroSituacao] = useState<FiltroSituacaoDiscente>('todas')
  const filtroExtra = useCallback(
    (d: any) =>
      itemDoCurso(d.tipo_curso, filtroCurso) &&
      discenteNaSituacao(d, filtroSituacao) &&
      discenteNoPeriodo(d, filtroPeriodo),
    [filtroPeriodo, filtroCurso, filtroSituacao],
  )
  const { role, profile } = useAuth()
  const isCapes = role === 'capes'
  const podeExcluir = !isCapes && (role === 'suporte' || role === 'coordenador')
  const isDocente = role === 'docente'
  const docenteIdLogado = profile?.docente_id
  const [docentes, setDocentes] = useState<Docente[]>([])
  const [projetos, setProjetos] = useState<ProjetoPesquisa[]>([])
  const [discenteParaVisualizar, setDiscenteParaVisualizar] = useState<Discente | null>(null)
  const [dialogoVisualizarAberto, setDialogoVisualizarAberto] = useState(false)
  const [importandoLattes, setImportandoLattes] = useState(false)
  const [dialogoLattesAberto, setDialogoLattesAberto] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [arquivoSelecionado, setArquivoSelecionado] = useState<File | null>(null)
  const [projetosDiscentesMap, setProjetosDiscentesMap] = useState<Map<number, number[]>>(new Map())
  const [vinculandoId, setVinculandoId] = useState<number | null>(null)
  // Muda a identidade do service para o CrudPage recarregar a lista depois de um vínculo
  const [versaoLista, setVersaoLista] = useState(0)
  const modalFileInputRef = useRef<HTMLInputElement>(null)
  const formStateRef = useRef<{
    isEditing: boolean
    formData: any
    setFormData: React.Dispatch<React.SetStateAction<any>>
  } | null>(null)

  const carregarProjetosDiscentes = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('projetos_discentes')
        .select('projeto_id, discente_id')
      if (!error && data) {
        const mapa = new Map<number, number[]>()
        data.forEach((row) => {
          const list = mapa.get(row.discente_id) || []
          list.push(row.projeto_id)
          mapa.set(row.discente_id, list)
        })
        setProjetosDiscentesMap(mapa)
      }
    } catch (err) {
      console.error('Falha ao carregar vínculos projetos_discentes:', err)
    }
  }, [])

  const concluirVinculo = async (
    discente: Discente,
    resultado: ResultadoVinculo,
    sucesso: string,
    log: { entidade: string; acao: 'criar' | 'editar'; detalhes: Record<string, unknown> },
  ) => {
    if (!('motivo' in resultado)) {
      toast.success(sucesso)
      void registrarLog({ ...log, entidade_id: discente.id })
    } else {
      const mensagens: Record<string, string> = {
        ja_possui_orientador:
          'Este discente já tem orientador. Você pode se incluir como coorientador.',
        sem_orientador: 'Este discente ainda não tem orientador. Assuma a orientação.',
        ja_e_orientador_principal: 'Você já é o orientador principal deste discente.',
        ja_vinculado: 'Você já está vinculado a este discente.',
        discente_nao_encontrado: 'Discente não encontrado.',
      }
      toast.error(
        resultado.motivo === 'erro'
          ? (resultado as { mensagem: string }).mensagem
          : mensagens[resultado.motivo] || 'Não foi possível concluir o vínculo.',
      )
    }
    setVersaoLista((v) => v + 1)
  }

  const handleAssumirOrientacao = async (discente: Discente) => {
    const docente = docenteIdLogado ? docenteObjMap.get(docenteIdLogado) : undefined
    if (!docenteIdLogado || !docente) {
      toast.error('Seu cadastro de docente não foi encontrado.')
      return
    }
    setVinculandoId(discente.id)
    try {
      const resultado = await assumirOrientacao({
        discenteId: discente.id,
        docenteId: docenteIdLogado,
        docenteNome: docente.nome,
      })
      await concluirVinculo(discente, resultado, 'Você agora é o orientador deste discente.', {
        entidade: 'discentes',
        acao: 'editar',
        detalhes: {
          nome: discente.nome,
          vinculo: 'assumiu_orientacao',
          docente_id: docenteIdLogado,
        },
      })
    } finally {
      setVinculandoId(null)
    }
  }

  useEffect(() => {
    Promise.all([docentesService.list(), projetosPesquisaService.list()])
      .then(([docList, projList]) => {
        setDocentes(docList)
        setProjetos(projList)
      })
      .catch(console.error)
    carregarProjetosDiscentes()
  }, [carregarProjetosDiscentes])

  const docenteObjMap = useMemo(() => {
    const m = new Map<number, Docente>()
    docentes.forEach((d) => m.set(d.id, d))
    return m
  }, [docentes])

  const projetoMap = useMemo(() => {
    const m = new Map<number, string>()
    projetos.forEach((p) => m.set(p.id, p.titulo))
    return m
  }, [projetos])

  const handleVisualizarDiscente = (d: Discente) => {
    setDiscenteParaVisualizar(d)
    setDialogoVisualizarAberto(true)
  }

  const validarEProcessarArquivoLattes = async (arquivoParaProcessar: File) => {
    const context = formStateRef.current
    if (!context) return

    setImportandoLattes(true)
    try {
      const arquivosLidos = await readLattesFiles([arquivoParaProcessar])
      if (arquivosLidos.length === 0) {
        toast.error('Nenhum arquivo XML válido encontrado.')
        return
      }

      const arquivo = arquivosLidos[0]
      const parser = new DOMParser()
      const doc = parser.parseFromString(arquivo.xml, 'text/xml')

      const parserError = doc.querySelector('parsererror')
      if (parserError) {
        toast.error('Erro ao ler a estrutura do arquivo XML.')
        return
      }

      const raiz = doc.querySelector('CURRICULO-VITAE')
      if (!raiz) {
        toast.error('XML não contém a raiz <CURRICULO-VITAE> oficial do Lattes.')
        return
      }

      const idLattes = (raiz.getAttribute('NUMERO-IDENTIFICADOR') || '').trim()

      const dadosGeraisEl = raiz.querySelector('DADOS-GERAIS')
      const nomeCompletoBruto = dadosGeraisEl?.getAttribute('NOME-COMPLETO') || ''
      const nomeCompleto = normalizarNomePessoa(nomeCompletoBruto)

      const nacionalidade =
        dadosGeraisEl?.getAttribute('PAIS-DE-NACIONALIDADE') ||
        dadosGeraisEl?.getAttribute('PAIS-DE-NASCIMENTO') ||
        dadosGeraisEl?.getAttribute('NACIONALIDADE') ||
        ''

      // Extração de MESTRADO ou DOUTORADO mais recente de FORMACAO-ACADEMICA-TITULACAO
      const formacaoEl = raiz.querySelector('FORMACAO-ACADEMICA-TITULACAO')
      let tipoCursoExtraido: string | null = null
      let anoConclusaoExtraido: string | null = null

      if (formacaoEl) {
        const itensFormacao: {
          tipo: string
          anoConclusao: string | null
          anoInicio: number
          order: number
        }[] = []
        formacaoEl.querySelectorAll('DOUTORADO, MESTRADO').forEach((el) => {
          const tag = el.tagName.toUpperCase()
          const tipo = tag === 'DOUTORADO' ? 'Doutorado' : 'Mestrado'
          const anoFim =
            el.getAttribute('ANO-DE-CONCLUSAO') ||
            el.getAttribute('ANO-DE-OBTENCAO-DO-TITULO') ||
            ''
          const anoIni = parseInt(el.getAttribute('ANO-DE-INICIO') || '0', 10) || 0
          const anoNum = parseInt(anoFim, 10) || 0
          itensFormacao.push({
            tipo,
            anoConclusao: anoFim.trim() || null,
            anoInicio: anoIni,
            order: anoNum * 100 + (tag === 'DOUTORADO' ? 2 : 1),
          })
        })

        if (itensFormacao.length > 0) {
          // Ordenar pelo mais recente (maior anoConclusao ou maior anoInicio)
          itensFormacao.sort((a, b) => b.order - a.order || b.anoInicio - a.anoInicio)
          tipoCursoExtraido = itensFormacao[0].tipo
          if (itensFormacao[0].anoConclusao) {
            anoConclusaoExtraido = itensFormacao[0].anoConclusao
          }
        }
      }

      // Validação no modo EDITAR: se nome do XML divergir claramente do discente aberto
      if (context.isEditing && context.formData.nome && context.formData.nome.trim()) {
        const nomeAtualNorm = normalizarNomePessoa(context.formData.nome).toLowerCase()
        const nomeLattesNorm = nomeCompleto.toLowerCase()

        if (nomeAtualNorm && nomeLattesNorm && nomeAtualNorm !== nomeLattesNorm) {
          const confirmou = window.confirm(
            `Atenção: O currículo Lattes importado pertence a "${nomeCompleto}", mas o registro atual é de "${context.formData.nome}".\n\nDeseja realmente aplicar os dados deste currículo ao discente selecionado?`,
          )
          if (!confirmou) {
            toast.info('Importação cancelada pelo usuário.')
            return
          }
        }
      }

      // Aplica os dados extraídos no formData
      context.setFormData((prev: any) => {
        const atualizado = { ...prev }

        if (nomeCompleto) {
          atualizado.nome = nomeCompleto
        }
        if (idLattes) {
          atualizado.id_lattes = idLattes
          // Preenche link_lattes caso não tenha
          if (!atualizado.link_lattes) {
            atualizado.link_lattes = `http://lattes.cnpq.br/${idLattes}`
          }
        }
        if (tipoCursoExtraido) {
          atualizado.tipo_curso = tipoCursoExtraido
        }
        if (anoConclusaoExtraido) {
          // O Lattes só traz o ano: vira fevereiro daquele ano (D-29), para alimentar o seletor de mês/ano
          const matchAno = anoConclusaoExtraido.match(/\b(19\d{2}|20\d{2})\b/)
          atualizado.ano_conclusao =
            (matchAno && normalizarMesAno(matchAno[1])) || anoConclusaoExtraido
        }
        if (nacionalidade && 'nacionalidade' in atualizado) {
          atualizado.nacionalidade = nacionalidade
        }

        return atualizado
      })

      toast.success(
        `Dados do Lattes importados com sucesso! Revise e clique em Salvar para gravar.`,
      )
      setDialogoLattesAberto(false)
      setArquivoSelecionado(null)
    } catch (err: any) {
      console.error('Erro ao importar Lattes:', err)
      toast.error(`Falha ao ler arquivo Lattes: ${err?.message || 'erro desconhecido'}`)
    } finally {
      setImportandoLattes(false)
      if (modalFileInputRef.current) {
        modalFileInputRef.current.value = ''
      }
    }
  }

  const handleValidarArquivos = (files: FileList | File[]) => {
    const list = Array.from(files)
    const valid = list.find((f) => {
      const ext = f.name.toLowerCase()
      return ext.endsWith('.xml') || ext.endsWith('.zip')
    })
    if (!valid) {
      toast.error('Selecione um arquivo .xml ou .zip válido exportado da Plataforma Lattes.')
      return
    }
    setArquivoSelecionado(valid)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      handleValidarArquivos(e.dataTransfer.files)
    }
  }

  // Definição de colunas conforme os Pedidos 2 e 4:
  // - Coluna Nome: rótulo "Nome", alinhamento à esquerda (cabeçalho e dados)
  // - Demais colunas: centralizadas (cabeçalho e dados)
  // - Coluna "Orientador": mostra docente vinculado (com suporte à cor laranja se status=false) ou fallback texto livre
  // - Coluna "Conclusão": ano de conclusão (vazio se nulo)
  const columns: ColumnDef<Discente>[] = useMemo(
    () => [
      {
        key: 'nome',
        label: 'Nome',
        mobileTitle: true,
        className: 'text-left font-medium text-slate-900',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (d) => {
          // Obtém projetos vinculados da ponte projetos_discentes com fallback para d.projeto_id
          const pIdsDaPonte = projetosDiscentesMap.get(d.id) || []
          const todosIds = Array.from(
            new Set([...pIdsDaPonte, ...(d.projeto_id ? [d.projeto_id] : [])]),
          )
          const nomesProjetos = todosIds
            .map((pid) => projetoMap.get(pid))
            .filter((nome): nome is string => Boolean(nome))

          return (
            <div className="flex flex-col items-start gap-0.5">
              <span>{normalizarNomePessoa(d.nome)}</span>
              {(d.tipo_curso || nomesProjetos.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-normal">
                  {d.tipo_curso && (
                    <span className="font-medium text-primary bg-primary/10 px-1.5 py-0.2 rounded whitespace-nowrap">
                      {d.tipo_curso}
                    </span>
                  )}
                  {nomesProjetos.map((titulo, idx) => (
                    <span key={idx} className="text-blue-700 line-clamp-1" title={titulo}>
                      • Projeto: {titulo.length > 35 ? `${titulo.slice(0, 35)}…` : titulo}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        },
      },
      {
        key: 'cpf',
        label: 'CPF',
        desktopOnly: true,
        className: 'text-center whitespace-nowrap',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (d) =>
          d.cpf ? (
            <span className="font-mono text-xs whitespace-nowrap">{formatarCpf(d.cpf)}</span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
      {
        key: 'data_ingresso',
        label: 'Ingresso',
        mobileSupport: true,
        className: 'text-center',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (d) =>
          exibirMesAno(d.data_ingresso) ? (
            <span className="font-mono text-xs">{exibirMesAno(d.data_ingresso)}</span>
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
        render: (d) => {
          const efetivo = statusEfetivoDiscente(d)
          return (
            <div className="flex justify-start md:justify-center items-center">
              <Badge
                variant="secondary"
                className={`border-0 whitespace-nowrap ${statusColors[efetivo] ?? ''}`}
              >
                {rotuloStatusDiscente(efetivo)}
              </Badge>
            </div>
          )
        },
      },
      {
        key: 'orientador' as any,
        label: 'Orientador',
        mobileSupport: true,
        className: 'text-left',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (d) => {
          const docenteVinculado =
            d.docente_orientador_id && docenteObjMap.has(d.docente_orientador_id)
              ? docenteObjMap.get(d.docente_orientador_id)
              : null

          if (docenteVinculado) {
            return (
              <div className="flex flex-col items-start gap-1">
                <DocenteNome
                  nome={docenteVinculado.nome}
                  status={docenteVinculado.status}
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

          if (d.orientador && d.orientador.trim()) {
            return (
              <span className="text-xs text-slate-700 font-medium">
                {normalizarNomePessoa(d.orientador)}
              </span>
            )
          }

          return <span className="text-slate-400 text-xs">—</span>
        },
      },
      {
        key: 'ano_conclusao' as any,
        label: 'Conclusão',
        mobileSupport: true,
        className: 'text-center',
        headerClassName: 'text-left font-semibold text-slate-700',
        render: (d) => {
          const conclusao = conclusaoParaExibicao(d)
          if (conclusao) {
            return (
              <span className="font-semibold text-slate-800 text-xs whitespace-nowrap">
                {conclusao}
              </span>
            )
          }
          return <span className="text-slate-400 text-xs">—</span>
        },
      },
    ],
    [docenteObjMap, projetoMap, projetosDiscentesMap],
  )

  const docentesOpcoes = useMemo(
    () => opcoesDeOrientador(role, docenteIdLogado, docentes),
    [role, docenteIdLogado, docentes],
  )

  const initialEmptyForm = useMemo(() => {
    if (isDocente && docenteIdLogado) {
      const meuDocente = docentes.find((d) => d.id === docenteIdLogado)
      return {
        ...emptyForm,
        docente_orientador_id: String(docenteIdLogado),
        orientador: meuDocente ? meuDocente.nome : '',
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
        placeholder: 'Nome completo do aluno',
      },
      {
        key: 'cpf',
        label: 'CPF',
        type: 'text',
        placeholder: '000.000.000-00',
        helperText: 'Apenas números ou formatado',
      },
      {
        key: 'data_ingresso',
        label: 'Ingresso (mês/ano)',
        type: 'month',
        required: true,
        placeholder: 'Selecione mês e ano de ingresso...',
        helperText: 'Mês e ano de matrícula inicial no programa',
        onValueChangeWithFormData: (val, currentData) =>
          aplicarSugestaoConclusao(currentData, { ...currentData, data_ingresso: val }),
      },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        required: true,
        options: [
          { value: 'em_andamento', label: 'Em andamento' },
          { value: 'titulado', label: 'Titulado' },
          { value: 'desligado', label: 'Desligado' },
        ],
        helperText:
          'Definido pela conclusão (mês/ano): sem conclusão ou mês futuro = Em andamento; a partir do mês da conclusão = Titulado. Desligado é marcado manualmente.',
      },
      {
        key: 'ano_conclusao',
        label: 'Conclusão (mês/ano)',
        type: 'month',
        placeholder: 'Selecione mês e ano de conclusão...',
        helperText:
          'Mestrado: 24 meses; doutorado: 48 (sugerido a partir do ingresso). Conclui no mês informado: para prorrogar, altere antes da data. Atualiza o status automaticamente.',
        onValueChangeWithFormData: (val, currentData) => aplicarConclusaoNoForm(currentData, val),
      },
      {
        key: 'tipo_curso',
        label: 'Tipo do Curso',
        type: 'select',
        options: [
          { value: 'Mestrado', label: 'Mestrado' },
          { value: 'Doutorado', label: 'Doutorado' },
          { value: 'Pós-Doutorado', label: 'Pós-Doutorado' },
          { value: 'Graduação', label: 'Graduação (aluno de IC)' },
        ],
        placeholder: 'Selecione o nível...',
        onValueChangeWithFormData: (val, currentData) =>
          aplicarSugestaoConclusao(currentData, { ...currentData, tipo_curso: val }),
      },
      {
        key: 'docente_orientador_id',
        label: isDocente ? 'Orientador (Você)' : 'Orientador (docente)',
        type: 'select',
        required: isDocente,
        options: docentesOpcoes,
        placeholder: 'Selecione o docente orientador...',
        helperText: isDocente
          ? 'Como docente, você só pode vincular orientações a si mesmo.'
          : 'Docente vinculado que orienta o discente',
        onValueChangeWithFormData: (val, currentData) =>
          aplicarOrientadorSelecionado({
            role,
            docenteIdLogado,
            valorSelecionado: val,
            docentes,
            formAtual: currentData,
          }),
      },
      {
        key: 'projeto_id',
        label: 'Projeto Principal',
        type: 'select',
        options: projetos.map((p) => ({
          value: String(p.id),
          label: `${p.titulo.slice(0, 70)}${p.titulo.length > 70 ? '…' : ''}`,
        })),
        placeholder: 'Selecione o projeto vinculado...',
        helperText:
          'Projeto de pesquisa em que o discente atua (também gerenciável em /projetos-pesquisa)',
      },
      {
        key: 'link_comprovacao',
        label: 'Link de Comprovação',
        type: 'url',
        placeholder: 'https://...',
        helperText: 'Ficha de matrícula ou documento comprobatório',
      },
      { key: 'observacoes', label: 'Observações', type: 'textarea', rows: 2 },
    ],
    [docentes, projetos, isDocente, role, docenteIdLogado, docentesOpcoes],
  )

  const customDiscentesService = useMemo(() => {
    return {
      ...discentesService,
      // Muda a identidade do service quando o vínculo muda, para o CrudPage recarregar a lista
      versaoLista,
      // D-25: o docente só vê os discentes que orienta, coorienta ou que estão sem orientador
      list: async () => {
        const todos = await discentesService.list()
        if (!isDocente) return todos
        let idsCoorientados: number[] = []
        if (docenteIdLogado) {
          const { data } = await supabase
            .from('orientacoes')
            .select('discente_id')
            .eq('docente_id', docenteIdLogado)
          idsCoorientados = (data ?? [])
            .map((r) => r.discente_id)
            .filter((id): id is number => id != null)
        }
        return discentesVisiveisAoDocente(todos, docenteIdLogado, idsCoorientados)
      },
      create: async (item: Partial<Discente>) => {
        const criado = await discentesService.create(item)
        if (criado?.id && item.projeto_id) {
          try {
            await supabase.from('projetos_discentes').upsert(
              {
                projeto_id: Number(item.projeto_id),
                discente_id: Number(criado.id),
                papel: 'participante',
              },
              { onConflict: 'projeto_id,discente_id' },
            )
          } catch (e) {
            console.error('Erro ao sincronizar projetos_discentes no create:', e)
          }
          await carregarProjetosDiscentes()
        }
        return criado
      },
      update: async (id: number | string, item: Partial<Discente>) => {
        // P-19: guarda o orientador anterior para sincronizar `orientacoes` se a coordenação trocar
        const trocaDeOrientador = item.docente_orientador_id !== undefined
        let anteriorId: number | null = null
        if (trocaDeOrientador) {
          const { data: atual } = await supabase
            .from('discentes')
            .select('docente_orientador_id')
            .eq('id', Number(id))
            .maybeSingle()
          anteriorId = atual?.docente_orientador_id ?? null
        }
        const atualizado = await discentesService.update(id, item)
        if (trocaDeOrientador) {
          const novoId = item.docente_orientador_id ? Number(item.docente_orientador_id) : null
          if (novoId !== anteriorId) {
            const res = await sincronizarTrocaDeOrientador({
              discenteId: Number(id),
              anteriorDocenteId: anteriorId,
              novoDocenteId: novoId,
            })
            if ('motivo' in res) {
              toast.error(
                'Orientador alterado, mas não foi possível atualizar as orientações. Ajuste na tela Orientações.',
              )
            }
          }
        }
        if (item.projeto_id !== undefined) {
          const numId = Number(id)
          try {
            if (item.projeto_id) {
              await supabase.from('projetos_discentes').upsert(
                {
                  projeto_id: Number(item.projeto_id),
                  discente_id: numId,
                  papel: 'participante',
                },
                { onConflict: 'projeto_id,discente_id' },
              )
            } else {
              // Se o usuário limpou o projeto no form, remove o vínculo da ponte correspondente
              await supabase.from('projetos_discentes').delete().eq('discente_id', numId)
            }
          } catch (e) {
            console.error('Erro ao sincronizar projetos_discentes no update:', e)
          }
          await carregarProjetosDiscentes()
        }
        return atualizado
      },
    }
  }, [carregarProjetosDiscentes, versaoLista, isDocente, docenteIdLogado])

  return (
    <>
      <CrudPage
        title="Discentes"
        icon={<Users className="h-6 w-6 text-primary shrink-0" />}
        service={customDiscentesService as any}
        columns={columns}
        fields={fields}
        emptyForm={initialEmptyForm}
        searchKey="nome"
        entityName="Discente"
        printModule="discentes"
        printQuery={
          filtroPeriodo ? `de=${periodoFiltro.inicio}&ate=${periodoFiltro.fim}` : undefined
        }
        filtroExtra={filtroExtra}
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <FiltroSegmentado<FiltroCurso>
              rotulo="Curso"
              valor={filtroCurso}
              opcoes={OPCOES_FILTRO_CURSO_DISCENTE}
              onChange={setFiltroCurso}
            />
            <FiltroSegmentado<FiltroSituacaoDiscente>
              rotulo="Situação"
              valor={filtroSituacao}
              opcoes={OPCOES_FILTRO_SITUACAO_DISCENTE}
              onChange={setFiltroSituacao}
            />
            <PeriodoFiltro
              valor={periodoFiltro}
              onChange={setPeriodoFiltro}
              rotulo="Vínculo no período"
            />
          </div>
        }
        tableHeaderClassName="bg-[#e9effc] sticky top-0 z-10"
        tableHeaderRowClassName="bg-[#e9effc] hover:bg-[#e9effc]"
        actionsHeaderClassName="text-left font-semibold text-slate-700"
        formHeaderActions={(ctx) => {
          formStateRef.current = ctx
          return (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={importandoLattes}
              onClick={() => {
                formStateRef.current = ctx
                setArquivoSelecionado(null)
                setDialogoLattesAberto(true)
              }}
              className="gap-1.5 h-8 text-xs font-medium border-primary/30 text-primary hover:bg-primary/10 hover:text-primary bg-white shadow-none"
              title="Importar dados do currículo Lattes (.xml ou .zip)"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importar Lattes</span>
            </Button>
          )
        }}
        tableName="discentes"
        transformSubmitData={(data) => prepararDiscenteParaGravar(data)}
        renderCustomActions={(item, { openEdit, openDelete, canEditItem, canDeleteItem }) => (
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => handleVisualizarDiscente(item)}
              className="h-8 w-8 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
              title="Visualizar Discente"
              aria-label="Visualizar Discente"
            >
              <Eye className="h-4 w-4 text-emerald-600" />
            </Button>
            <AcoesVinculoOrientacao
              role={role}
              docenteId={docenteIdLogado}
              discente={item}
              ocupado={vinculandoId === item.id}
              onAssumir={() => handleAssumirOrientacao(item)}
            />
            {canEditItem && (
              <Button
                variant="ghost"
                size="icon"
                onClick={openEdit}
                className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10 shrink-0"
                title="Editar Discente"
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
                title="Excluir Discente"
              >
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            )}
          </div>
        )}
      />

      <VisualizarDiscenteDialog
        open={dialogoVisualizarAberto}
        onOpenChange={setDialogoVisualizarAberto}
        discente={discenteParaVisualizar}
        docentes={docentes}
        projetos={projetos}
      />

      {/* Modal de Importação Lattes com Drag-and-Drop (mesma estrutura de Docentes / ImportarLattesDialog) */}
      <Dialog
        open={dialogoLattesAberto}
        onOpenChange={(aberto) => {
          if (!importandoLattes) {
            setDialogoLattesAberto(aberto)
            if (!aberto) setArquivoSelecionado(null)
          }
        }}
      >
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl text-primary font-bold">
              <Upload className="h-5 w-5 text-primary" />
              Importar Currículo Lattes do Discente (XML / ZIP)
            </DialogTitle>
            <DialogDescription className="text-slate-600">
              Arraste ou selecione o arquivo <strong>.xml</strong> ou <strong>.zip</strong>{' '}
              exportado da Plataforma Lattes. O sistema extrairá nome, ID Lattes, nível de curso e
              ano de conclusão para pré-preencher o formulário do discente.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Área Drag and Drop */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => modalFileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-primary bg-primary/5 scale-[0.99]'
                  : 'border-slate-300 hover:border-primary/60 hover:bg-slate-50'
              }`}
            >
              <input
                ref={modalFileInputRef}
                type="file"
                accept=".xml,.zip"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleValidarArquivos(e.target.files)
                  }
                }}
              />
              <div className="flex flex-col items-center justify-center space-y-2">
                <div className="p-3 bg-primary/10 rounded-full text-primary">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="text-sm font-medium text-slate-800">
                  Arraste e solte o arquivo aqui ou{' '}
                  <span className="text-primary underline">clique para procurar</span>
                </p>
                <p className="text-xs text-slate-500">
                  Formatos aceitos: <strong>.xml</strong> ou <strong>.zip</strong> oficial do Lattes
                  (CNPq).
                </p>
              </div>
            </div>

            {/* Aviso explicativo */}
            <div className="flex items-start gap-2.5 p-3 rounded-md bg-amber-50 text-amber-900 border border-amber-200/70 text-xs">
              <Info className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold text-amber-950">Aviso sobre o preenchimento:</p>
                <p className="mt-0.5 text-amber-800">
                  A importação apenas pré-preenche os campos do formulário atual (nome, ID Lattes,
                  tipo de curso e ano de conclusão). A gravação no banco só ocorre ao clicar em{' '}
                  <strong>Salvar</strong>.
                </p>
              </div>
            </div>

            {/* Arquivo selecionado */}
            {arquivoSelecionado && (
              <div className="space-y-1.5 border rounded-md p-3 bg-slate-50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    Arquivo selecionado
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setArquivoSelecionado(null)
                      if (modalFileInputRef.current) modalFileInputRef.current.value = ''
                    }}
                    disabled={importandoLattes}
                    className="text-xs text-rose-600 hover:underline disabled:opacity-40"
                  >
                    Trocar arquivo
                  </button>
                </div>
                <div className="flex items-center justify-between p-2 rounded bg-white border border-slate-200 text-xs">
                  <div className="flex items-center gap-2 overflow-hidden mr-2">
                    {arquivoSelecionado.name.toLowerCase().endsWith('.zip') ? (
                      <FileArchive className="h-4 w-4 text-amber-600 shrink-0" />
                    ) : (
                      <FileCode className="h-4 w-4 text-sky-600 shrink-0" />
                    )}
                    <span
                      className="font-medium text-slate-800 truncate"
                      title={arquivoSelecionado.name}
                    >
                      {arquivoSelecionado.name}
                    </span>
                    <span className="text-slate-400 text-[11px] shrink-0">
                      ({(arquivoSelecionado.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={importandoLattes}
              onClick={() => {
                setDialogoLattesAberto(false)
                setArquivoSelecionado(null)
              }}
              className="bg-white hover:bg-slate-50"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!arquivoSelecionado || importandoLattes}
              onClick={() => {
                if (arquivoSelecionado) {
                  validarEProcessarArquivoLattes(arquivoSelecionado)
                }
              }}
              className="gap-2 bg-primary hover:bg-primary/90"
            >
              {importandoLattes ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processando Lattes...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Aplicar dados ao formulário
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

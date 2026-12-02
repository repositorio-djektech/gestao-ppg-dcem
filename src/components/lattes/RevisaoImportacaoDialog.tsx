import { BadgeCategoriaDocente } from '@/components/docentes/BadgeCategoriaDocente'
import React, { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import {
  Users,
  FileText,
  Users2,
  FlaskConical,
  Award,
  Wrench,
  Lightbulb,
  Calendar,
  Lock,
  ChevronDown,
  ArrowRight,
  Database,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
  Check,
  AlertOctagon,
  X,
  UserCheck,
} from 'lucide-react'
import type { ResultadoProcessamentoLattes } from '@/lib/lattes/processor'
import type { TabelaAlvoId } from '@/lib/lattes/types'
import {
  mapearDadosParaRevisao,
  type TabelaRevisaoAgrupada,
  type ItemAmostraDocente,
  type ItemAmostraPublicacao,
  type ItemAmostraOrientacao,
  type ItemAmostraProjeto,
  type ItemAmostraPremiacao,
  type ItemAmostraProducaoTecnica,
  type ItemAmostraPatente,
  type ItemAmostraEvento,
} from '@/lib/lattes/revisao'
import { janelaImportacaoPadrao } from '@/lib/lattes/quadrienio'
import { useAuth } from '@/hooks/use-auth'

import {
  gravarDadosLattes,
  converterLattesDocente,
  converterLattesPublicacao,
  converterLattesOrientacao,
  converterLattesProjeto,
  converterLattesPremiacao,
  converterLattesProducaoTecnica,
  converterLattesPatente,
  converterLattesEvento,
  type RelatorioGravacaoLattes,
  type SupabaseClientLike,
} from '@/lib/lattes/gravar'
import {
  sugerirDocentesAutoresParaTexto,
  sugerirCoautoresParaTexto,
  resolverDocenteOrientador,
  type SugestaoVinculoDocenteAutor,
  type SugestaoVinculoCoautor,
} from '@/lib/lattes/resolucao-vinculos'
import { sugestoesRejeitadasService } from '@/services/sugestoes-rejeitadas'
import { normalizarTitulo } from '@/lib/lattes/dedupe'

import { RevisaoBoundary, RevisaoErrorBoundary } from './RevisaoBoundary'
export { RevisaoBoundary, RevisaoErrorBoundary }

export interface RevisaoImportacaoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  resultado: ResultadoProcessamentoLattes | null
  onVoltarParaUpload?: () => void
  onGravacaoSucesso?: (relatorio: RelatorioGravacaoLattes) => void
  supabaseClient?: SupabaseClientLike
  /** Janela usada na importação (D-31). Sem ela, vale a janela padrão. */
  janela?: { anoInicio: number; anoFim: number }
}

const TABELAS_ORDEM: Array<{
  id: TabelaAlvoId
  rotulo: string
  icone: React.ComponentType<{ className?: string }>
}> = [
  { id: 'docentes', rotulo: 'Docentes', icone: Users },
  { id: 'publicacoes', rotulo: 'Publicações', icone: FileText },
  { id: 'orientacoes', rotulo: 'Orientações', icone: Users2 },
  { id: 'projetos_pesquisa', rotulo: 'Projetos', icone: FlaskConical },
  { id: 'premiacoes', rotulo: 'Premiações', icone: Award },
  { id: 'producao_tecnica', rotulo: 'Produção Técnica', icone: Wrench },
  { id: 'patentes', rotulo: 'Patentes', icone: Lightbulb },
  { id: 'eventos', rotulo: 'Eventos', icone: Calendar },
]

const ITENS_POR_PAGINA = 10

export function RevisaoImportacaoDialog({
  open,
  onOpenChange,
  resultado,
  onVoltarParaUpload,
  onGravacaoSucesso,
  supabaseClient,
  janela,
}: RevisaoImportacaoDialogProps) {
  const { role, profile } = useAuth()
  const { anoInicio: ANO_INICIO, anoFim: ANO_FIM } = janela ?? janelaImportacaoPadrao()
  // Estado de tabelas selecionadas (todos marcados por padrão)
  const [tabelasSelecionadas, setTabelasSelecionadas] = useState<Record<TabelaAlvoId, boolean>>({
    docentes: true,
    publicacoes: true,
    orientacoes: true,
    projetos_pesquisa: true,
    premiacoes: true,
    producao_tecnica: true,
    patentes: true,
    eventos: true,
  })

  // Fator de Impacto JCR editável por publicação no diálogo de revisão
  const [jcrPorPublicacao, setJcrPorPublicacao] = useState<Record<string, number | null>>({})

  // Handlers para ações rápidas de confirmar / rejeitar sugestões de vínculos
  const handleToggleDocenteAutor = (pubId: string, docenteId: number, aceitar: boolean) => {
    setDecisoesDocentesAutores((prev) => {
      const atual = prev[pubId] || { aceitos: new Set(), rejeitados: new Set() }
      const novosAceitos = new Set(atual.aceitos)
      const novosRejeitados = new Set(atual.rejeitados)

      if (aceitar) {
        novosAceitos.add(docenteId)
        novosRejeitados.delete(docenteId)
      } else {
        novosAceitos.delete(docenteId)
        novosRejeitados.add(docenteId)
      }

      return {
        ...prev,
        [pubId]: { aceitos: novosAceitos, rejeitados: novosRejeitados },
      }
    })
  }

  const handlePersistirRejeicaoDocente = async (pubChave: string, docenteId: number) => {
    try {
      const client = supabaseClient || (await import('@/lib/supabase/client')).supabase
      await sugestoesRejeitadasService.rejeitarSugestao(
        {
          tipoVinculo: 'publicacao_docente',
          origemIdentificador: pubChave,
          alvoIdentificador: String(docenteId),
          motivo: 'Rejeitado pelo usuário na revisão Lattes',
        },
        client,
      )
      setRejeicoesSalvas((prev) => [
        ...prev,
        {
          tipo_vinculo: 'publicacao_docente',
          origem_identificador: pubChave,
          alvo_identificador: String(docenteId),
        },
      ])
    } catch (e) {
      console.error('Erro ao persistir rejeição de docente:', e)
    }
  }

  const handleToggleCoautor = (pubId: string, alvoKey: string, aceitar: boolean) => {
    setDecisoesCoautores((prev) => {
      const atual = prev[pubId] || { aceitos: new Set(), rejeitados: new Set() }
      const novosAceitos = new Set(atual.aceitos)
      const novosRejeitados = new Set(atual.rejeitados)

      if (aceitar) {
        novosAceitos.add(alvoKey)
        novosRejeitados.delete(alvoKey)
      } else {
        novosAceitos.delete(alvoKey)
        novosRejeitados.add(alvoKey)
      }

      return {
        ...prev,
        [pubId]: { aceitos: novosAceitos, rejeitados: novosRejeitados },
      }
    })
  }

  const handlePersistirRejeicaoCoautor = async (pubChave: string, alvoKey: string) => {
    try {
      const client = supabaseClient || (await import('@/lib/supabase/client')).supabase
      await sugestoesRejeitadasService.rejeitarSugestao(
        {
          tipoVinculo: 'publicacao_coautor',
          origemIdentificador: pubChave,
          alvoIdentificador: alvoKey,
          motivo: 'Rejeitado pelo usuário na revisão Lattes',
        },
        client,
      )
      setRejeicoesSalvas((prev) => [
        ...prev,
        {
          tipo_vinculo: 'publicacao_coautor',
          origem_identificador: pubChave,
          alvo_identificador: alvoKey,
        },
      ])
    } catch (e) {
      console.error('Erro ao persistir rejeição de coautor:', e)
    }
  }

  // Dados de referência para Etapa R3: Docentes, Discentes, Egressos e Rejeições
  const [docentesRevisao, setDocentesRevisao] = useState<
    Array<{ id: number; nome: string; categoria: any; id_lattes: string | null }>
  >([])
  const [discentesRevisao, setDiscentesRevisao] = useState<
    Array<{
      id: number
      nome: string
      status: any
      docente_orientador_id?: number | null
      orientador?: string | null
    }>
  >([])
  const [egressosRevisao, setEgressosRevisao] = useState<Array<{ id: number; nome: string }>>([])
  const [rejeicoesSalvas, setRejeicoesSalvas] = useState<
    Array<{ tipo_vinculo: string; origem_identificador: string; alvo_identificador: string }>
  >([])

  // Estados locais das decisões de vínculos do usuário na tela de revisão:
  // Chave: pubId ou oriId. Valor: Map/Set de aceitos ou rejeitados.
  const [decisoesDocentesAutores, setDecisoesDocentesAutores] = useState<
    Record<string, { aceitos: Set<number>; rejeitados: Set<number> }>
  >({})
  const [decisoesCoautores, setDecisoesCoautores] = useState<
    Record<string, { aceitos: Set<string>; rejeitados: Set<string> }>
  >({})
  const [decisoesOrientadores, setDecisoesOrientadores] = useState<
    Record<string, { aceitoDocenteId: number | null; rejeitadoDocenteIds: Set<number> }>
  >({})

  React.useEffect(() => {
    // Carrega docentes, discentes, egressos e rejeições salvas para matching R3
    const carregarReferencias = async () => {
      try {
        const client = supabaseClient || (await import('@/lib/supabase/client')).supabase
        const [docRes, discRes, egRes, rejList] = await Promise.all([
          client.from('docentes').select('id, nome, categoria, id_lattes'),
          client.from('discentes').select('id, nome, status, docente_orientador_id, orientador'),
          client.from('egressos').select('id, nome'),
          sugestoesRejeitadasService.listarTodas(client),
        ])
        if (docRes.data) setDocentesRevisao(docRes.data)
        if (discRes.data) setDiscentesRevisao(discRes.data)
        if (egRes.data) setEgressosRevisao(egRes.data)
        if (rejList) setRejeicoesSalvas(rejList)
      } catch (e) {
        console.error('Erro ao carregar referências para revisão R3:', e)
      }
    }
    carregarReferencias()
  }, [supabaseClient])

  // Estados de gravação
  const [gravando, setGravando] = useState(false)
  const [relatorioGravacao, setRelatorioGravacao] = useState<RelatorioGravacaoLattes | null>(null)
  const [erroFatalGravacao, setErroFatalGravacao] = useState<string | null>(null)

  // Aba ativa
  const [abaAtiva, setAbaAtiva] = useState<TabelaAlvoId>('publicacoes')

  // Limite de registros visíveis por tabela (paginação com "carregar mais")
  const [limitesPaginacao, setLimitesPaginacao] = useState<Record<TabelaAlvoId, number>>({
    docentes: ITENS_POR_PAGINA,
    publicacoes: ITENS_POR_PAGINA,
    orientacoes: ITENS_POR_PAGINA,
    projetos_pesquisa: ITENS_POR_PAGINA,
    premiacoes: ITENS_POR_PAGINA,
    producao_tecnica: ITENS_POR_PAGINA,
    patentes: ITENS_POR_PAGINA,
    eventos: ITENS_POR_PAGINA,
  })

  // Processa mapeamento das tabelas
  const dadosPorTabela: Record<TabelaAlvoId, TabelaRevisaoAgrupada> | null = useMemo(() => {
    if (!resultado) return null
    return mapearDadosParaRevisao(resultado)
  }, [resultado])

  // Contagens totais globais
  const totaisGlobais = useMemo(() => {
    if (!dadosPorTabela) {
      return { inseridos: 0, atualizados: 0, ignorados: 0, tabelasMarcadas: 0 }
    }
    let inseridos = 0
    let atualizados = 0
    let ignorados = 0
    let tabelasMarcadas = 0

    TABELAS_ORDEM.forEach(({ id }) => {
      const marcada = tabelasSelecionadas[id]
      if (marcada) {
        tabelasMarcadas++
        inseridos += dadosPorTabela[id].inseridos
        atualizados += dadosPorTabela[id].atualizados
        ignorados += dadosPorTabela[id].ignorados
      }
    })

    return { inseridos, atualizados, ignorados, tabelasMarcadas }
  }, [dadosPorTabela, tabelasSelecionadas])

  const toggleTabela = (id: TabelaAlvoId) => {
    if (gravando) return
    setTabelasSelecionadas((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  const alternarTodasTabelas = (marcarTodas: boolean) => {
    if (gravando) return
    setTabelasSelecionadas({
      docentes: marcarTodas,
      publicacoes: marcarTodas,
      orientacoes: marcarTodas,
      projetos_pesquisa: marcarTodas,
      premiacoes: marcarTodas,
      producao_tecnica: marcarTodas,
      patentes: marcarTodas,
      eventos: marcarTodas,
    })
  }

  const carregarMaisItens = (tabelaId: TabelaAlvoId) => {
    setLimitesPaginacao((prev) => ({
      ...prev,
      [tabelaId]: (prev[tabelaId] || ITENS_POR_PAGINA) + ITENS_POR_PAGINA,
    }))
  }

  // Prepara dados para gravação respeitando TODAS as tabelas marcadas
  const itensParaGravar = useMemo(() => {
    if (!resultado) {
      return {
        docentes: [],
        publicacoes: [],
        orientacoes: [],
        projetos_pesquisa: [],
        premiacoes: [],
        producao_tecnica: [],
        patentes: [],
        eventos: [],
      }
    }

    const resList = Array.isArray(resultado.resultados) ? resultado.resultados : []

    // 1. Docentes se marcados
    const listaDocentes = tabelasSelecionadas.docentes
      ? resList
          .map((r) => r.docente)
          .filter((d): d is NonNullable<typeof d> => Boolean(d))
          .map(converterLattesDocente)
      : []

    // 2. Publicações se marcadas (inclui vínculos estruturados de docentes autores e coautores)
    const listaPublicacoes = tabelasSelecionadas.publicacoes
      ? resList.flatMap((r) =>
          (Array.isArray(r.publicacoes) ? r.publicacoes : []).map((pub, idx) => {
            const pubConv = converterLattesPublicacao(pub)
            const pubId = `pub-${r.id_lattes}-${idx}`
            const jcrInformado = jcrPorPublicacao[pubId]
            if (jcrInformado !== undefined) {
              pubConv.fator_impacto_jcr = jcrInformado
            }

            // Etapa R3: Docentes autores aceitos
            const chavePubOrigem = `${normalizarTitulo(pub.titulo)}_${pub.ano || ''}`
            const rejDocPub = new Set<string | number>(
              rejeicoesSalvas
                .filter(
                  (rej) =>
                    rej.tipo_vinculo === 'publicacao_docente' &&
                    (rej.origem_identificador === chavePubOrigem ||
                      rej.origem_identificador === pubId),
                )
                .map((rej) => rej.alvo_identificador),
            )
            const decisaoDoc = decisoesDocentesAutores[pubId]
            if (decisaoDoc) {
              decisaoDoc.rejeitados.forEach((id) => rejDocPub.add(id))
            }

            const sugestoesDoc = sugerirDocentesAutoresParaTexto({
              autoresTexto: pub.autores,
              docentes: docentesRevisao,
              chaveOrigem: chavePubOrigem,
              idsRejeitados: rejDocPub,
            })

            const docentesAceitos = sugestoesDoc
              .filter((s) => {
                if (decisaoDoc?.rejeitados.has(s.docenteId)) return false
                if (decisaoDoc?.aceitos.has(s.docenteId)) return true
                return s.aceita
              })
              .map((s) => s.docenteId)

            // Inclui o próprio docente dono do currículo se cadastrado
            const docDono = docentesRevisao.find((d) => d.id_lattes === r.id_lattes)
            if (docDono && !docentesAceitos.includes(docDono.id)) {
              if (!decisaoDoc?.rejeitados.has(docDono.id) && !rejDocPub.has(docDono.id)) {
                docentesAceitos.push(docDono.id)
              }
            }

            pubConv.docentes_autores_ids = docentesAceitos

            // Etapa R3: Coautores discentes/egressos aceitos
            const rejCoautPub = new Set<string>(
              rejeicoesSalvas
                .filter(
                  (rej) =>
                    rej.tipo_vinculo === 'publicacao_coautor' &&
                    (rej.origem_identificador === chavePubOrigem ||
                      rej.origem_identificador === pubId),
                )
                .map((rej) => rej.alvo_identificador),
            )
            const decisaoCoaut = decisoesCoautores[pubId]
            if (decisaoCoaut) {
              decisaoCoaut.rejeitados.forEach((k) => rejCoautPub.add(k))
            }

            const sugestoesCoaut = sugerirCoautoresParaTexto({
              autoresTexto: pub.autores,
              discentes: discentesRevisao,
              egressos: egressosRevisao,
              chaveOrigem: chavePubOrigem,
              alvosRejeitados: rejCoautPub,
            })

            const coautoresAceitos = sugestoesCoaut
              .filter((s) => {
                const key = s.discenteId ? `discente:${s.discenteId}` : `egresso:${s.egressoId}`
                if (decisaoCoaut?.rejeitados.has(key)) return false
                if (decisaoCoaut?.aceitos.has(key)) return true
                return s.aceita
              })
              .map((s) => ({
                tipo: s.tipo,
                discente_id: s.discenteId ?? null,
                egresso_id: s.egressoId ?? null,
                nome: s.nome,
                grau_confianca: s.grauConfianca,
              }))

            pubConv.coautores_programa = coautoresAceitos

            return pubConv
          }),
        )
      : []

    // 3. Orientações se marcadas
    const listaOrientacoes = tabelasSelecionadas.orientacoes
      ? resList.flatMap((r) =>
          (Array.isArray(r.orientacoes) ? r.orientacoes : []).map((ori, idx) => {
            const oriConv = converterLattesOrientacao(ori, {
              id_lattes: r.id_lattes,
              nome: r.nome_docente,
            })

            const oriId = `ori-${r.id_lattes}-${idx}`
            const decisaoOri = decisoesOrientadores[oriId]
            if (decisaoOri?.aceitoDocenteId) {
              oriConv.docente_id = decisaoOri.aceitoDocenteId
            }

            return oriConv
          }),
        )
      : []

    // 5. Projetos de pesquisa se marcados
    const listaProjetos = tabelasSelecionadas.projetos_pesquisa
      ? resList.flatMap((r) =>
          (Array.isArray(r.projetos) ? r.projetos : []).map((proj) =>
            converterLattesProjeto(proj, {
              id_lattes: r.id_lattes,
              nome: r.nome_docente,
            }),
          ),
        )
      : []

    // 6. Premiações se marcadas
    const listaPremiacoes = tabelasSelecionadas.premiacoes
      ? resList.flatMap((r) =>
          (Array.isArray(r.premiacoes) ? r.premiacoes : []).map((prem) =>
            converterLattesPremiacao(prem, {
              nome: r.nome_docente,
            }),
          ),
        )
      : []

    // 7. Produção técnica se marcada
    const listaProducoesTecnicas = tabelasSelecionadas.producao_tecnica
      ? resList.flatMap((r) =>
          (Array.isArray(r.producoes_tecnicas) ? r.producoes_tecnicas : []).map((pt) =>
            converterLattesProducaoTecnica(pt, { id_lattes: r.id_lattes, nome: r.nome_docente }),
          ),
        )
      : []

    // 8. Patentes se marcadas
    const listaPatentes = tabelasSelecionadas.patentes
      ? resList.flatMap((r) =>
          (Array.isArray(r.patentes) ? r.patentes : []).map((pat) =>
            converterLattesPatente(pat, { id_lattes: r.id_lattes, nome: r.nome_docente }),
          ),
        )
      : []

    // 9. Eventos se marcados
    const listaEventos = tabelasSelecionadas.eventos
      ? resList.flatMap((r) =>
          (Array.isArray(r.eventos) ? r.eventos : []).map((eve) =>
            converterLattesEvento(eve, {
              nome: r.nome_docente,
            }),
          ),
        )
      : []

    return {
      docentes: listaDocentes,
      publicacoes: listaPublicacoes,
      orientacoes: listaOrientacoes,
      projetos_pesquisa: listaProjetos,
      premiacoes: listaPremiacoes,
      producao_tecnica: listaProducoesTecnicas,
      patentes: listaPatentes,
      eventos: listaEventos,
    }
  }, [
    resultado,
    tabelasSelecionadas,
    jcrPorPublicacao,
    docentesRevisao,
    discentesRevisao,
    egressosRevisao,
    rejeicoesSalvas,
    decisoesDocentesAutores,
    decisoesCoautores,
    decisoesOrientadores,
  ])

  // Contagem de registros a serem processados pelo gravarDadosLattes
  const totalRegistrosAptosGravacao =
    itensParaGravar.docentes.length +
    itensParaGravar.publicacoes.length +
    itensParaGravar.orientacoes.length +
    itensParaGravar.projetos_pesquisa.length +
    itensParaGravar.premiacoes.length +
    itensParaGravar.producao_tecnica.length +
    itensParaGravar.patentes.length +
    itensParaGravar.eventos.length

  const handleConfirmarEGravar = async () => {
    if (gravando || totaisGlobais.tabelasMarcadas === 0) return

    setGravando(true)
    setErroFatalGravacao(null)
    setRelatorioGravacao(null)

    try {
      // O papel e o docente de quem importa limitam o que a RLS deixa gravar (ex.: docente só
      // registra a própria participação em projetos)
      const relatorio = await gravarDadosLattes(itensParaGravar, supabaseClient, {
        papelUsuario: role,
        docenteIdUsuario: profile?.docente_id ?? null,
      })

      setRelatorioGravacao(relatorio)

      // Notifica o componente pai se ao menos uma tabela gravou com sucesso (inseridos ou atualizados > 0)
      const gravouAlgo =
        relatorio.docentes.inseridos > 0 ||
        relatorio.docentes.atualizados > 0 ||
        relatorio.publicacoes.inseridos > 0 ||
        relatorio.publicacoes.atualizados > 0 ||
        relatorio.orientacoes.inseridos > 0 ||
        relatorio.orientacoes.atualizados > 0 ||
        relatorio.projetos_pesquisa.inseridos > 0 ||
        relatorio.projetos_pesquisa.atualizados > 0 ||
        relatorio.premiacoes.inseridos > 0 ||
        relatorio.premiacoes.atualizados > 0 ||
        relatorio.producao_tecnica.inseridos > 0 ||
        relatorio.producao_tecnica.atualizados > 0 ||
        relatorio.patentes.inseridos > 0 ||
        relatorio.patentes.atualizados > 0 ||
        relatorio.eventos.inseridos > 0 ||
        relatorio.eventos.atualizados > 0

      if (gravouAlgo && onGravacaoSucesso) {
        onGravacaoSucesso(relatorio)
      }
    } catch (err) {
      console.error('Erro ao executar gravação dos dados Lattes:', err)
      setErroFatalGravacao(
        err instanceof Error ? err.message : 'Erro inesperado durante a gravação dos dados.',
      )
    } finally {
      setGravando(false)
    }
  }

  if (!resultado || !dadosPorTabela) {
    return null
  }

  const tabelaAtual = dadosPorTabela[abaAtiva]
  const limiteAtual = limitesPaginacao[abaAtiva] || ITENS_POR_PAGINA
  const itensVisiveis = tabelaAtual.itens.slice(0, limiteAtual)
  const temMaisItens = tabelaAtual.itens.length > limiteAtual

  const handleDialogChange = (novoOpen: boolean) => {
    // Bloqueia fechar durante a gravação
    if (gravando) return
    onOpenChange(novoOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent
        className="max-w-5xl w-[95vw] h-[92vh] max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden"
        onEscapeKeyDown={(e) => {
          if (gravando) {
            e.preventDefault()
          }
        }}
        onPointerDownOutside={(e) => {
          if (gravando) {
            e.preventDefault()
          }
        }}
      >
        <RevisaoErrorBoundary onVoltar={onVoltarParaUpload || (() => onOpenChange(false))}>
          {/* Cabeçalho */}
          <DialogHeader className="p-5 pb-3 border-b bg-slate-50/70 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2 text-xl text-primary font-bold">
                  <Database className="h-5 w-5 text-primary" />
                  Revisão de Importação Lattes
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-600 mt-1">
                  Revise os dados extraídos dos currículos e selecione as tabelas para confirmação e
                  gravação no banco Supabase.
                </DialogDescription>
              </div>

              {/* Badges de Contagem Geral */}
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="bg-emerald-50 text-emerald-800 border-emerald-200 text-xs px-2.5 py-1"
                  title={`Itens únicos no período (${ANO_INICIO}-${ANO_FIM}) mapeados para inclusão`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  <strong>{totaisGlobais.inseridos}</strong> novos a inserir
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-sky-50 text-sky-800 border-sky-200 text-xs px-2.5 py-1"
                  title="Registros para atualização cadastral no banco"
                >
                  <Info className="h-3.5 w-3.5 mr-1 text-sky-600" />
                  <strong>{totaisGlobais.atualizados}</strong> a atualizar
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-amber-50 text-amber-800 border-amber-200 text-xs px-2.5 py-1"
                  title="Descartados pelo filtro do período, por tipo não importado (TCC, monografia) ou por deduplicação"
                >
                  <AlertTriangle className="h-3.5 w-3.5 mr-1 text-amber-600" />
                  <strong>{totaisGlobais.ignorados}</strong> ignorados / duplicados
                </Badge>
              </div>
            </div>

            {/* Banner explicativo de escopo de gravação e ações de marcação */}
            <div className="mt-3 flex items-center justify-between bg-blue-50/80 border border-blue-200/80 rounded-md px-3 py-2 text-xs text-blue-900">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-blue-600 shrink-0" />
                <span>
                  <strong>Subetapa 2C — Gravação Completa no Banco:</strong> Disponível para todas
                  as <strong>9 tabelas</strong> do sistema. {resultado.curriculosProcessadosCount}{' '}
                  currículo(s) pronto(s) para sincronização.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => alternarTodasTabelas(true)}
                  disabled={gravando}
                  className="text-primary hover:underline text-[11px] font-medium disabled:opacity-50"
                >
                  Marcar todas
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => alternarTodasTabelas(false)}
                  disabled={gravando}
                  className="text-slate-500 hover:text-slate-700 text-[11px] disabled:opacity-50"
                >
                  Desmarcar todas
                </button>
              </div>
            </div>
          </DialogHeader>

          {/* Corpo principal: Navegação por abas de tabelas + Amostra de Dados */}
          <div className="flex-1 overflow-hidden p-5 flex flex-col">
            <Tabs
              value={abaAtiva}
              onValueChange={(val) => setAbaAtiva(val as TabelaAlvoId)}
              className="flex-1 flex flex-col overflow-hidden"
            >
              {/* Barra de Seleção de Tabelas: abas em múltiplas linhas (wrap) sem scroll lateral */}
              <div className="pb-2 shrink-0 border-b">
                <TabsList className="bg-slate-100 p-1.5 h-auto flex flex-wrap w-full justify-start gap-1.5 rounded-lg">
                  {TABELAS_ORDEM.map(({ id, rotulo, icone: Icone }) => {
                    const info = dadosPorTabela[id]
                    const marcada = tabelasSelecionadas[id]

                    return (
                      <div
                        key={id}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded transition-colors ${
                          abaAtiva === id
                            ? 'bg-white shadow-sm ring-1 ring-slate-200'
                            : 'hover:bg-slate-200/60'
                        }`}
                      >
                        <Checkbox
                          id={`chk-${id}`}
                          checked={marcada}
                          onCheckedChange={() => toggleTabela(id)}
                          disabled={gravando}
                          className="data-[state=checked]:bg-primary h-3.5 w-3.5"
                          title="Incluir/excluir tabela da gravação"
                        />
                        <TabsTrigger
                          value={id}
                          className={`text-xs px-2 py-1 gap-1.5 flex items-center shadow-none data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:font-semibold ${
                            !marcada ? 'opacity-50' : ''
                          }`}
                        >
                          <Icone className="h-3.5 w-3.5" />
                          <span>{rotulo}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                              info.inseridos > 0
                                ? 'bg-primary/10 text-primary font-bold'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {info.inseridos}
                          </span>
                        </TabsTrigger>
                      </div>
                    )
                  })}
                </TabsList>
              </div>

              {/* Painéis de Conteúdo por Tabela - Cada aba isolada com RevisaoBoundary */}
              {TABELAS_ORDEM.map(({ id, rotulo }) => {
                const dados = dadosPorTabela[id] || {
                  titulo: rotulo,
                  descricao: '',
                  inseridos: 0,
                  atualizados: 0,
                  ignorados: 0,
                  itens: [],
                }
                const marcada = Boolean(tabelasSelecionadas[id])
                const itensSecao = Array.isArray(dados.itens) ? dados.itens : []
                const limiteSecao = limitesPaginacao[id] || ITENS_POR_PAGINA
                const itensVisiveisSecao = itensSecao.slice(0, limiteSecao)
                const temMaisItensSecao = itensSecao.length > limiteSecao

                return (
                  <TabsContent
                    key={id}
                    value={id}
                    className="flex-1 flex flex-col overflow-hidden mt-3 p-0 data-[state=inactive]:hidden"
                  >
                    <RevisaoBoundary nomeSecao={dados.titulo || rotulo}>
                      {/* Resumo da Tabela Selecionada */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 gap-2 shrink-0">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-slate-900">
                              {dados.titulo}
                            </h3>
                            {!marcada && (
                              <Badge
                                variant="outline"
                                className="text-slate-400 border-slate-300 text-[10px]"
                              >
                                Excluída da gravação
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{dados.descricao}</p>
                        </div>

                        {/* Contadores da seção */}
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-slate-600 bg-slate-100 px-2 py-1 rounded">
                            Total encontrados:{' '}
                            <strong>{(dados.inseridos || 0) + (dados.ignorados || 0)}</strong>
                          </span>
                          <span className="text-emerald-700 bg-emerald-50 px-2 py-1 rounded border border-emerald-200">
                            A inserir: <strong>{dados.inseridos || 0}</strong>
                          </span>
                          <span className="text-amber-700 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                            Ignorados: <strong>{dados.ignorados || 0}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Tabela de Amostra Paginada */}
                      <div className="flex-1 overflow-auto border rounded-md bg-white">
                        {itensSecao.length === 0 ? (
                          <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500">
                            <Filter className="h-8 w-8 text-slate-300 mb-2" />
                            <p className="text-sm font-medium">
                              Nenhum registro encontrado nesta seção.
                            </p>
                            <p className="text-xs text-slate-400 mt-1 max-w-sm">
                              Não foram detectados itens para esta categoria no recorte do período (
                              {ANO_INICIO}–{ANO_FIM}) nos currículos processados.
                            </p>
                          </div>
                        ) : (
                          <Table>
                            <TableHeader className="bg-[#e9effc] sticky top-0 z-10 shadow-sm">
                              {renderCabecalhoTabela(id)}
                            </TableHeader>
                            <TableBody>
                              {renderLinhasTabela(id, itensVisiveisSecao, {
                                jcrPorPublicacao,
                                setJcrPorPublicacao,
                                gravando,
                                docentesRevisao,
                                discentesRevisao,
                                egressosRevisao,
                                rejeicoesSalvas,
                                decisoesDocentesAutores,
                                decisoesCoautores,
                                decisoesOrientadores,
                                onToggleDocenteAutor: handleToggleDocenteAutor,
                                onPersistirRejeicaoDocente: handlePersistirRejeicaoDocente,
                                onToggleCoautor: handleToggleCoautor,
                                onPersistirRejeicaoCoautor: handlePersistirRejeicaoCoautor,
                              })}
                            </TableBody>
                          </Table>
                        )}
                      </div>

                      {/* Rodapé da tabela com paginação "Carregar mais" */}
                      {itensSecao.length > 0 && (
                        <div className="pt-3 flex items-center justify-between text-xs text-slate-500 shrink-0">
                          <span>
                            Exibindo {Math.min(limiteSecao, itensSecao.length)} de{' '}
                            {itensSecao.length} registros
                          </span>
                          {temMaisItensSecao && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => carregarMaisItens(id)}
                              className="h-8 gap-1.5 text-xs text-slate-700"
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                              Carregar mais 10 registros
                            </Button>
                          )}
                        </div>
                      )}
                    </RevisaoBoundary>
                  </TabsContent>
                )
              })}
            </Tabs>

            {/* Painel de Resultado pós-gravação ou Erro */}
            {relatorioGravacao && (
              <div className="mt-3 p-3.5 rounded-md border bg-slate-50 text-xs space-y-2 shrink-0 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    {relatorioGravacao.erros.length > 0 ? (
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    )}
                    <span>
                      {relatorioGravacao.erros.length > 0
                        ? 'Gravação concluída com ocorrências:'
                        : 'Resultado da gravação:'}
                    </span>
                  </div>
                  {relatorioGravacao.erros.length > 0 && (
                    <Badge
                      variant="outline"
                      className="bg-amber-50 text-amber-800 border-amber-300"
                    >
                      {relatorioGravacao.erros.length} ocorrência(s): itens que NÃO foram gravados
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {TABELAS_ORDEM.map(({ id, rotulo, icone: Icone }) => {
                    const cont = (relatorioGravacao as any)[id] as
                      { inseridos: number; atualizados: number; ignorados: number } | undefined
                    const marcada = tabelasSelecionadas[id]

                    return (
                      <div key={id} className="bg-white p-2.5 rounded border border-slate-200">
                        <div className="flex items-center justify-between font-medium text-slate-800 mb-1">
                          <span className="flex items-center gap-1.5">
                            <Icone className="h-3.5 w-3.5 text-primary" />
                            {rotulo}
                          </span>
                          {!marcada && (
                            <span className="text-[10px] text-slate-400 font-normal">
                              Não selecionada
                            </span>
                          )}
                        </div>
                        {marcada && cont ? (
                          <div className="text-slate-600 text-[11px] space-y-0.5">
                            <p>
                              <strong className="text-emerald-700 font-semibold">
                                {cont.inseridos} inserido(s)
                              </strong>
                              ,{' '}
                              <strong className="text-sky-700 font-semibold">
                                {cont.atualizados} atualizado(s)
                              </strong>
                              {cont.ignorados > 0 && (
                                <span className="text-slate-400">
                                  {' '}
                                  ({cont.ignorados} ignorado(s))
                                </span>
                              )}
                            </p>
                          </div>
                        ) : (
                          <p className="text-slate-400 text-[11px]">
                            Tabela excluída pelo usuário.
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Alunos e vínculos criados a partir das orientações e projetos (D-31, D-33) */}
                {((relatorioGravacao.egressos?.inseridos ?? 0) > 0 ||
                  (relatorioGravacao.vinculos?.projetos_participantes ?? 0) > 0) && (
                  <p className="text-[11px] text-slate-600">
                    {(relatorioGravacao.egressos?.inseridos ?? 0) > 0 && (
                      <span className="mr-3">
                        <strong className="text-emerald-700">
                          {relatorioGravacao.egressos?.inseridos} egresso(s)
                        </strong>{' '}
                        criado(s) a partir de orientações concluídas.
                      </span>
                    )}
                    {(relatorioGravacao.vinculos?.projetos_participantes ?? 0) > 0 && (
                      <span>
                        <strong className="text-emerald-700">
                          {relatorioGravacao.vinculos?.projetos_participantes} participação(ões)
                        </strong>{' '}
                        registrada(s) em projetos.
                      </span>
                    )}
                  </p>
                )}

                {/* Erros detalhados se houver */}
                {relatorioGravacao.erros.length > 0 && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded p-2 text-[11px] text-amber-900 max-h-48 overflow-y-auto">
                    <p className="font-semibold mb-1">
                      Itens não gravados e o motivo (confira antes de importar de novo):
                    </p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {relatorioGravacao.erros.map((e, idx) => (
                        <li key={idx}>
                          <span className="capitalize font-medium">[{e.tabela}]</span> {e.item}:{' '}
                          {e.mensagem}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {erroFatalGravacao && (
              <div className="mt-3 p-3 rounded-md bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2 shrink-0">
                <AlertOctagon className="h-4 w-4 text-rose-600 shrink-0" />
                <span>Falha na gravação: {erroFatalGravacao}</span>
              </div>
            )}
          </div>

          {/* Rodapé da Janela Modal */}
          <DialogFooter className="p-4 border-t bg-slate-50/80 shrink-0 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              {onVoltarParaUpload && !gravando && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onVoltarParaUpload}
                  disabled={gravando}
                  className="text-xs"
                >
                  Voltar ao upload
                </Button>
              )}
              <span className="hidden sm:inline">
                {totaisGlobais.tabelasMarcadas} de {TABELAS_ORDEM.length} tabelas selecionadas
                {totalRegistrosAptosGravacao > 0 && (
                  <> ({totalRegistrosAptosGravacao} registros aptos para gravação)</>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={gravando}
                onClick={() => onOpenChange(false)}
              >
                {relatorioGravacao ? 'Concluir e fechar' : 'Fechar revisão'}
              </Button>

              {/* Botão de gravação: habilitado quando há tabelas marcadas */}
              {totaisGlobais.tabelasMarcadas === 0 ? (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div>
                        <Button
                          type="button"
                          size="sm"
                          disabled
                          className="gap-2 cursor-not-allowed bg-slate-300 text-slate-600 hover:bg-slate-300"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Confirmar e gravar
                        </Button>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="max-w-xs text-center bg-slate-900 text-white"
                    >
                      <p className="text-xs font-medium">Selecione ao menos uma tabela</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleConfirmarEGravar}
                  disabled={gravando}
                  className="gap-2 bg-primary hover:bg-primary/90 text-white min-w-[170px]"
                >
                  {gravando ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Gravando...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Confirmar e gravar ({totalRegistrosAptosGravacao} registros)
                    </>
                  )}
                </Button>
              )}
            </div>
          </DialogFooter>
        </RevisaoErrorBoundary>
      </DialogContent>
    </Dialog>
  )
}

/** Renderiza o cabeçalho correspondente à tabela */
function renderCabecalhoTabela(tabelaId: TabelaAlvoId) {
  switch (tabelaId) {
    case 'docentes':
      return (
        <TableRow>
          <TableHead className="w-[30%]">Nome do Docente</TableHead>
          <TableHead className="w-[18%]">ID Lattes</TableHead>
          <TableHead className="w-[18%]">ORCID</TableHead>
          <TableHead className="w-[20%]">Instituição / Vínculo</TableHead>
          <TableHead className="w-[14%]">E-mail</TableHead>
        </TableRow>
      )
    case 'publicacoes':
      return (
        <TableRow>
          <TableHead className="w-[8%]">Tipo</TableHead>
          <TableHead className="w-[30%]">Título</TableHead>
          <TableHead className="w-[6%]">Ano</TableHead>
          <TableHead className="w-[14%]">Periódico / Livro</TableHead>
          <TableHead className="w-[28%]">Autores & Vínculos Sugeridos (R3)</TableHead>
          <TableHead className="w-[14%]">Fator JCR</TableHead>
        </TableRow>
      )
    case 'orientacoes':
      return (
        <TableRow>
          <TableHead className="w-[14%]">Nível / Tipo</TableHead>
          <TableHead className="w-[26%]">Título do Trabalho</TableHead>
          <TableHead className="w-[26%]">Orientando & Vínculo Orientador (R3)</TableHead>
          <TableHead className="w-[14%]">Instituição</TableHead>
          <TableHead className="w-[8%]">Ano</TableHead>
          <TableHead className="w-[12%]">Situação</TableHead>
        </TableRow>
      )
    case 'projetos_pesquisa':
      return (
        <TableRow>
          <TableHead className="w-[40%]">Nome do Projeto</TableHead>
          <TableHead className="w-[12%]">Período</TableHead>
          <TableHead className="w-[12%]">Situação</TableHead>
          <TableHead className="w-[14%]">Papel</TableHead>
          <TableHead className="w-[22%]">Financiadores</TableHead>
        </TableRow>
      )
    case 'premiacoes':
      return (
        <TableRow>
          <TableHead className="w-[45%]">Nome da Premiação / Título</TableHead>
          <TableHead className="w-[12%]">Ano</TableHead>
          <TableHead className="w-[43%]">Entidade Promotora</TableHead>
        </TableRow>
      )
    case 'producao_tecnica':
      return (
        <TableRow>
          <TableHead className="w-[18%]">Tipo</TableHead>
          <TableHead className="w-[42%]">Título da Produção Técnica</TableHead>
          <TableHead className="w-[10%]">Ano</TableHead>
          <TableHead className="w-[30%]">Autores / Finalidade</TableHead>
        </TableRow>
      )
    case 'patentes':
      return (
        <TableRow>
          <TableHead className="w-[40%]">Título da Patente</TableHead>
          <TableHead className="w-[15%]">Registro / Código</TableHead>
          <TableHead className="w-[10%]">Ano</TableHead>
          <TableHead className="w-[15%]">Categoria</TableHead>
          <TableHead className="w-[20%]">Instituição de Depósito</TableHead>
        </TableRow>
      )
    case 'eventos':
      return (
        <TableRow>
          <TableHead className="w-[16%]">Tipo</TableHead>
          <TableHead className="w-[32%]">Nome do Evento</TableHead>
          <TableHead className="w-[32%]">Título Apresentado / Trabalho</TableHead>
          <TableHead className="w-[8%]">Ano</TableHead>
          <TableHead className="w-[12%]">Local</TableHead>
        </TableRow>
      )
  }
}

/** Renderiza texto de forma segura ou travessão '—' se nulo/vazio */
function textoSeguro(val: unknown): string {
  if (val === null || val === undefined) return '—'
  if (Array.isArray(val)) {
    const limpo = val.filter((x) => x !== null && x !== undefined && String(x).trim() !== '')
    return limpo.length > 0 ? limpo.join(', ') : '—'
  }
  const str = String(val).trim()
  return str.length > 0 ? str : '—'
}

/** Renderiza as linhas dos registros correspondentes */
interface OpcoesLinhasTabela {
  jcrPorPublicacao?: Record<string, number | null>
  setJcrPorPublicacao?: React.Dispatch<React.SetStateAction<Record<string, number | null>>>
  gravando?: boolean
  docentesRevisao?: Array<{ id: number; nome: string; categoria: any; id_lattes: string | null }>
  discentesRevisao?: Array<{
    id: number
    nome: string
    status: any
    docente_orientador_id?: number | null
    orientador?: string | null
  }>
  egressosRevisao?: Array<{ id: number; nome: string }>
  rejeicoesSalvas?: Array<{
    tipo_vinculo: string
    origem_identificador: string
    alvo_identificador: string
  }>
  decisoesDocentesAutores?: Record<string, { aceitos: Set<number>; rejeitados: Set<number> }>
  decisoesCoautores?: Record<string, { aceitos: Set<string>; rejeitados: Set<string> }>
  decisoesOrientadores?: Record<
    string,
    { aceitoDocenteId: number | null; rejeitadoDocenteIds: Set<number> }
  >
  onToggleDocenteAutor?: (pubId: string, docenteId: number, aceitar: boolean) => void
  onPersistirRejeicaoDocente?: (pubChave: string, docenteId: number) => void
  onToggleCoautor?: (pubId: string, alvoKey: string, aceitar: boolean) => void
  onPersistirRejeicaoCoautor?: (pubChave: string, alvoKey: string) => void
}

function renderLinhasTabela(tabelaId: TabelaAlvoId, itens: any[], opcoes: OpcoesLinhasTabela = {}) {
  const { jcrPorPublicacao = {}, setJcrPorPublicacao, gravando = false } = opcoes
  if (!Array.isArray(itens)) return null

  switch (tabelaId) {
    case 'docentes':
      return itens.map((d: ItemAmostraDocente, idx: number) => {
        const item = d ?? ({} as Partial<ItemAmostraDocente>)
        const key = item.id ?? `docente-${idx}`
        return (
          <TableRow key={key}>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.nome)}</TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.id_lattes)}
            </TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.orcid)}
            </TableCell>
            <TableCell className="text-slate-600">{textoSeguro(item.instituicao)}</TableCell>
            <TableCell className="text-slate-600 text-xs">{textoSeguro(item.email)}</TableCell>
          </TableRow>
        )
      })

    case 'publicacoes':
      return itens.map((p: ItemAmostraPublicacao, idx: number) => {
        const item = p ?? ({} as Partial<ItemAmostraPublicacao>)
        const key = item.id ?? `pub-${idx}`
        const tipoStr = String(item.tipo ?? '').toUpperCase()
        const doiStr = item.doi ? String(item.doi).trim() : ''
        const autoresStr = textoSeguro(item.autores)
        const valorJcrAtual = jcrPorPublicacao[key] ?? item.fator_impacto_jcr ?? ''

        // Resolução de Docentes Autores para esta publicação
        const chavePubOrigem = `${normalizarTitulo(item.titulo || '')}_${item.ano || ''}`
        const decisaoDoc = opcoes.decisoesDocentesAutores?.[key]
        const rejDocPub = new Set<string | number>(
          (opcoes.rejeicoesSalvas || [])
            .filter(
              (r) =>
                r.tipo_vinculo === 'publicacao_docente' &&
                (r.origem_identificador === chavePubOrigem || r.origem_identificador === key),
            )
            .map((r) => r.alvo_identificador),
        )

        const sugestoesDoc =
          opcoes.docentesRevisao && autoresStr !== '—'
            ? sugerirDocentesAutoresParaTexto({
                autoresTexto: autoresStr,
                docentes: opcoes.docentesRevisao,
                chaveOrigem: chavePubOrigem,
                idsRejeitados: rejDocPub,
              })
            : []

        // Resolução de Coautores Discentes / Egressos
        const decisaoCoaut = opcoes.decisoesCoautores?.[key]
        const rejCoautPub = new Set<string>(
          (opcoes.rejeicoesSalvas || [])
            .filter(
              (r) =>
                r.tipo_vinculo === 'publicacao_coautor' &&
                (r.origem_identificador === chavePubOrigem || r.origem_identificador === key),
            )
            .map((r) => r.alvo_identificador),
        )

        const sugestoesCoaut =
          opcoes.discentesRevisao && autoresStr !== '—'
            ? sugerirCoautoresParaTexto({
                autoresTexto: autoresStr,
                discentes: opcoes.discentesRevisao,
                egressos: opcoes.egressosRevisao || [],
                chaveOrigem: chavePubOrigem,
                alvosRejeitados: rejCoautPub,
              })
            : []

        return (
          <TableRow key={key}>
            <TableCell>
              <Badge
                variant="outline"
                className={`text-[10px] uppercase font-semibold ${
                  tipoStr === 'ARTIGO'
                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                    : tipoStr === 'LIVRO'
                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                      : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                }`}
              >
                {textoSeguro(item.tipo)}
              </Badge>
            </TableCell>
            <TableCell className="font-medium text-slate-900">
              {textoSeguro(item.titulo)}
              {doiStr && doiStr !== '-' && doiStr !== '—' && (
                <span className="block text-[11px] font-mono text-slate-400 mt-0.5">
                  DOI: {doiStr}
                </span>
              )}
            </TableCell>
            <TableCell className="text-slate-600 font-mono text-xs">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell className="text-slate-600 text-xs">{textoSeguro(item.veiculo)}</TableCell>
            <TableCell className="text-slate-700 text-xs max-w-sm space-y-2">
              <div className="text-slate-500 line-clamp-2" title={autoresStr}>
                {autoresStr}
              </div>

              {/* Vínculos estruturados de Docentes Autores */}
              {sugestoesDoc.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded p-1.5 space-y-1">
                  <span className="text-[10px] font-semibold text-slate-700 block">
                    Docentes Autores identificados:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {sugestoesDoc.map((sug) => {
                      const aceito = decisaoDoc
                        ? decisaoDoc.aceitos.has(sug.docenteId)
                        : sug.aceita && !decisaoDoc?.rejeitados.has(sug.docenteId)
                      const rejeitado = decisaoDoc
                        ? decisaoDoc.rejeitados.has(sug.docenteId)
                        : sug.rejeitada

                      return (
                        <div
                          key={sug.docenteId}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border ${
                            aceito
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-medium'
                              : rejeitado
                                ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                          title={`${sug.motivoMatch} (Confiança: ${Math.round(sug.grauConfianca * 100)}%)`}
                        >
                          <span>{sug.nome}</span>
                          <span className="text-[9px] opacity-75 font-mono">
                            {Math.round(sug.grauConfianca * 100)}%
                          </span>
                          {!gravando && (
                            <div className="flex items-center ml-0.5">
                              {aceito ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    opcoes.onToggleDocenteAutor?.(key, sug.docenteId, false)
                                    opcoes.onPersistirRejeicaoDocente?.(
                                      chavePubOrigem,
                                      sug.docenteId,
                                    )
                                  }}
                                  className="hover:text-rose-600 ml-0.5"
                                  title="Rejeitar sugestão e não vincular"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    opcoes.onToggleDocenteAutor?.(key, sug.docenteId, true)
                                  }
                                  className="hover:text-emerald-700 ml-0.5 text-slate-600"
                                  title="Aceitar e vincular docente à publicação"
                                >
                                  <Check className="h-2.5 w-2.5 text-emerald-600" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Vínculos de Coautores Programa (Discentes/Egressos) */}
              {sugestoesCoaut.length > 0 && (
                <div className="bg-sky-50/70 border border-sky-200 rounded p-1.5 space-y-1">
                  <span className="text-[10px] font-semibold text-sky-900 block">
                    Coautores Discentes / Egressos:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {sugestoesCoaut.map((sug) => {
                      const alvoKey = sug.discenteId
                        ? `discente:${sug.discenteId}`
                        : `egresso:${sug.egressoId}`
                      const aceito = decisaoCoaut
                        ? decisaoCoaut.aceitos.has(alvoKey)
                        : sug.aceita && !decisaoCoaut?.rejeitados.has(alvoKey)
                      const rejeitado = decisaoCoaut
                        ? decisaoCoaut.rejeitados.has(alvoKey)
                        : sug.rejeitada

                      return (
                        <div
                          key={alvoKey}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border ${
                            aceito
                              ? 'bg-sky-100 text-sky-900 border-sky-300 font-medium'
                              : rejeitado
                                ? 'bg-slate-100 text-slate-400 border-slate-200 line-through'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                          }`}
                          title={`${sug.motivoMatch} (Confiança: ${Math.round(sug.grauConfianca * 100)}%)`}
                        >
                          <span>{sug.nome}</span>
                          <span className="text-[9px] opacity-75 font-mono">
                            {Math.round(sug.grauConfianca * 100)}%
                          </span>
                          {!gravando && (
                            <div className="flex items-center ml-0.5">
                              {aceito ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    opcoes.onToggleCoautor?.(key, alvoKey, false)
                                    opcoes.onPersistirRejeicaoCoautor?.(chavePubOrigem, alvoKey)
                                  }}
                                  className="hover:text-rose-600 ml-0.5"
                                  title="Rejeitar coautoria"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => opcoes.onToggleCoautor?.(key, alvoKey, true)}
                                  className="hover:text-emerald-700 ml-0.5 text-slate-600"
                                  title="Confirmar coautoria"
                                >
                                  <Check className="h-2.5 w-2.5 text-emerald-600" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </TableCell>
            <TableCell>
              <Input
                type="number"
                step="0.001"
                min="0"
                max="999.999"
                placeholder="Ex: 3.850"
                className="h-8 text-xs font-mono w-24 bg-white"
                value={valorJcrAtual ?? ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? null : parseFloat(e.target.value)
                  if (setJcrPorPublicacao) {
                    setJcrPorPublicacao((prev) => ({
                      ...prev,
                      [key]: val !== null && !isNaN(val) ? val : null,
                    }))
                  }
                }}
                disabled={gravando}
              />
            </TableCell>
          </TableRow>
        )
      })

    case 'orientacoes':
      return itens.map((o: ItemAmostraOrientacao, idx: number) => {
        const item = o ?? ({} as Partial<ItemAmostraOrientacao>)
        const key = item.id ?? `ori-${idx}`
        const statusStr = String(item.status ?? '').trim()
        const tipoOri = item.tipo_orientacao ? String(item.tipo_orientacao).trim() : ''

        // Identifica discente correspondente na base para orientador resolvido
        const discenteNome = textoSeguro(item.orientando)
        const discenteCadastrado =
          opcoes.discentesRevisao && discenteNome !== '—'
            ? opcoes.discentesRevisao.find(
                (d) =>
                  d.nome.trim().toLowerCase() === discenteNome.trim().toLowerCase() ||
                  (d.nome.length > 5 && discenteNome.toLowerCase().includes(d.nome.toLowerCase())),
              )
            : null

        return (
          <TableRow key={key}>
            <TableCell>
              <Badge variant="outline" className="text-[10px] bg-slate-50 border-slate-200">
                {textoSeguro(item.tipo)}
              </Badge>
              {tipoOri && tipoOri !== '—' && (
                <span className="block text-[10px] text-slate-400 mt-0.5">{tipoOri}</span>
              )}
            </TableCell>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.titulo)}</TableCell>
            <TableCell className="text-slate-700 text-xs space-y-1">
              <span className="font-medium block">{discenteNome}</span>
              {discenteCadastrado ? (
                <div className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                  <UserCheck className="h-3 w-3 text-emerald-600 shrink-0" />
                  <span>
                    Discente cadastrado{' '}
                    {discenteCadastrado.docente_orientador_id
                      ? '(Orientador já vinculado)'
                      : '(Vinculará orientador docente)'}
                  </span>
                </div>
              ) : (
                <span className="text-[10px] text-slate-400 block">
                  Novo discente a ser cadastrado
                </span>
              )}
            </TableCell>
            <TableCell className="text-slate-600 text-xs">
              {textoSeguro(item.instituicao)}
            </TableCell>
            <TableCell className="text-slate-600 font-mono text-xs">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  (statusStr ?? '').toLowerCase().includes('conclu')
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {textoSeguro(item.status)}
              </Badge>
            </TableCell>
          </TableRow>
        )
      })

    case 'projetos_pesquisa':
      return itens.map((proj: ItemAmostraProjeto, idx: number) => {
        const item = proj ?? ({} as Partial<ItemAmostraProjeto>)
        const key = item.id ?? `proj-${idx}`
        const financStr = textoSeguro(item.financiadores)
        const anoIni = item.ano_inicio ? String(item.ano_inicio).trim() : ''
        const anoFim = item.ano_fim ? String(item.ano_fim).trim() : ''
        const periodoStr = anoIni || anoFim ? `${anoIni || '—'} - ${anoFim || 'atual'}` : '—'
        return (
          <TableRow key={key}>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.nome)}</TableCell>
            <TableCell className="font-mono text-xs text-slate-600">{periodoStr}</TableCell>
            <TableCell className="text-xs text-slate-600">{textoSeguro(item.situacao)}</TableCell>
            <TableCell className="text-xs text-slate-600">
              {textoSeguro(item.responsavel)}
            </TableCell>
            <TableCell className="text-xs text-slate-500 truncate max-w-xs" title={financStr}>
              {financStr}
            </TableCell>
          </TableRow>
        )
      })

    case 'premiacoes':
      return itens.map((pr: ItemAmostraPremiacao, idx: number) => {
        const item = pr ?? ({} as Partial<ItemAmostraPremiacao>)
        const key = item.id ?? `prem-${idx}`
        return (
          <TableRow key={key}>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.nome)}</TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell className="text-slate-600 text-xs">{textoSeguro(item.entidade)}</TableCell>
          </TableRow>
        )
      })

    case 'producao_tecnica':
      return itens.map((pt: ItemAmostraProducaoTecnica, idx: number) => {
        const item = pt ?? ({} as Partial<ItemAmostraProducaoTecnica>)
        const key = item.id ?? `pt-${idx}`
        const finStr = textoSeguro(item.finalidade)
        return (
          <TableRow key={key}>
            <TableCell>
              <Badge variant="outline" className="text-[10px] bg-slate-50 border-slate-200">
                {textoSeguro(item.tipo)}
              </Badge>
            </TableCell>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.titulo)}</TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell className="text-slate-500 text-xs truncate max-w-xs" title={finStr}>
              {finStr}
            </TableCell>
          </TableRow>
        )
      })

    case 'patentes':
      return itens.map((pat: ItemAmostraPatente, idx: number) => {
        const item = pat ?? ({} as Partial<ItemAmostraPatente>)
        const key = item.id ?? `pat-${idx}`
        return (
          <TableRow key={key}>
            <TableCell className="font-medium text-slate-900">{textoSeguro(item.titulo)}</TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.numero_registro)}
            </TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell className="text-xs text-slate-600">
              <BadgeCategoriaDocente categoria={item.categoria} mostrarSemCategoria />
            </TableCell>
            <TableCell className="text-xs text-slate-600">
              {textoSeguro(item.instituicao_deposito)}
            </TableCell>
          </TableRow>
        )
      })

    case 'eventos':
      return itens.map((e: ItemAmostraEvento, idx: number) => {
        const item = e ?? ({} as Partial<ItemAmostraEvento>)
        const key = item.id ?? `evento-${idx}`
        const tipoStr = String(item.tipo ?? '')
        const isTrabalho = (tipoStr ?? '').toLowerCase().includes('trabalho')
        return (
          <TableRow key={key}>
            <TableCell>
              <Badge
                variant="outline"
                className={`text-[10px] ${
                  isTrabalho
                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {textoSeguro(item.tipo)}
              </Badge>
            </TableCell>
            <TableCell className="font-medium text-slate-900">
              {textoSeguro(item.nome_evento)}
            </TableCell>
            <TableCell className="text-slate-600 text-xs">
              {textoSeguro(item.titulo_trabalho)}
            </TableCell>
            <TableCell className="font-mono text-xs text-slate-600">
              {textoSeguro(item.ano)}
            </TableCell>
            <TableCell className="text-slate-500 text-xs">{textoSeguro(item.cidade)}</TableCell>
          </TableRow>
        )
      })
  }
}

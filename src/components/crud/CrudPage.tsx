import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { TablePaginationFooter } from './TablePaginationFooter'
import { FrameHorizontalScrollbar } from './FrameHorizontalScrollbar'
import { useCrudData } from '@/hooks/use-crud-data'
import { useAuth } from '@/hooks/use-auth'
import type { CrudService } from '@/services/crud'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Search, Plus, Edit, Trash2, Printer } from 'lucide-react'
import { toast } from 'sonner'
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
import { cn, formatarCpf } from '@/lib/utils'
import { toTitleCase } from '@/lib/titleCase'
import { ErroDeValidacao } from '@/lib/erros'
import { normalizarCamposAno } from '@/lib/datas/ano'
import { normalizarCamposMesAno } from '@/lib/datas/mes-ano'
import { CrudFormDialog } from './CrudFormDialog'
import type { ColumnDef, FieldDef } from './types'
export type { ColumnDef, FieldDef } from './types'
export { CrudPageTypes } from './types'
import { registrarLog } from '@/services/logs'
import {
  podeCriarNaTabela,
  podeEditarRegistro,
  podeExcluirRegistro,
  type TabelaMapeada,
  type ContextoPermissaoRegistro,
} from '@/services/permissoes'

interface CrudPageProps<T extends { id: number | string }> {
  title: string
  description?: string
  icon?: React.ReactNode
  service: CrudService<T>
  columns: ColumnDef<T>[]
  fields: FieldDef[]
  emptyForm: Record<string, any>
  searchKey: keyof T
  entityName: string
  tableName?: TabelaMapeada
  printModule?: string
  /** Parâmetros extras da impressão (ex.: `de=2021&ate=2023`), para ela herdar o filtro de período. */
  printQuery?: string
  tableHeaderClassName?: string
  tableHeaderRowClassName?: string
  actionsHeaderClassName?: string
  /** Docente só consulta esta tela: não mostra a coluna Ações (D-27). */
  ocultarAcoesParaDocente?: boolean
  renderCustomActions?: (
    item: T,
    defaultActions: {
      openEdit: () => void
      openDelete: () => void
      canEditItem?: boolean
      canDeleteItem?: boolean
    },
  ) => ReactNode
  formHeaderActions?:
    | ReactNode
    | ((context: {
        isEditing: boolean
        formData: any
        setFormData: React.Dispatch<React.SetStateAction<any>>
      }) => ReactNode)
  getContextoItem?: (item: T) => ContextoPermissaoRegistro | undefined
  customFilterItem?: (item: T, termo: string, normalizar: (val: any) => string) => boolean
  /** Filtro extra (ex.: por período), aplicado antes da busca textual. Precisa ter identidade estável. */
  filtroExtra?: (item: T) => boolean
  /** Controles extras (ex.: filtro de período) mostrados acima da tabela. */
  toolbarExtra?: ReactNode
  transformSubmitData?: (
    formData: Record<string, any>,
    editingId: number | string | null,
  ) => Record<string, any>
  /** Campos de texto que viram null quando vazios (ex.: colunas com CHECK que não aceitam ''). */
  camposVaziosComoNulo?: string[]
  /** Prepara o formulário ao editar (ex.: separar um campo composto em dois campos de tela). */
  prepararFormularioEdicao?: (item: T) => Record<string, any>
}

export function CrudPage<T extends { id: number | string }>({
  title,
  description,
  icon,
  service,
  columns,
  fields,
  emptyForm,
  searchKey,
  entityName,
  tableName,
  printModule,
  printQuery,
  tableHeaderClassName,
  tableHeaderRowClassName,
  actionsHeaderClassName,
  renderCustomActions,
  ocultarAcoesParaDocente,
  formHeaderActions,
  getContextoItem,
  customFilterItem,
  filtroExtra,
  toolbarExtra,
  transformSubmitData,
  prepararFormularioEdicao,
  camposVaziosComoNulo,
}: CrudPageProps<T>) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const destaqueParam = searchParams.get('destaque')

  const { role, profile } = useAuth()
  const { data, loading, create, update, remove } = useCrudData(service)
  const [searchTerm, setSearchTerm] = useState('')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | string | null>(null)
  const [page, setPage] = useState(1)
  const [submitting, setSubmitting] = useState(false)
  const tableContainerRef = useRef<HTMLDivElement>(null)
  const [formData, setFormData] = useState<Record<string, any>>(emptyForm)
  const [idParaExcluir, setIdParaExcluir] = useState<number | string | null>(null)
  const [fieldOptions, setFieldOptions] = useState<
    Record<string, { value: string; label: string }[]>
  >({})
  const [destaqueId, setDestaqueId] = useState<string | null>(null)
  const jaProcessouDestaqueRef = useRef<string | null>(null)

  // Inferência ou tabela explícita
  const tabelaEfetiva = tableName || entityName.toLowerCase().replace(/\s+/g, '_')
  const docenteIdLogado = profile?.docente_id

  // Permissão de criação na tabela
  const canCreate = podeCriarNaTabela(role, tabelaEfetiva, docenteIdLogado)

  // O usuário em geral tem direito a ver coluna de ações caso possa editar algo, excluir algo ou haja customActions
  const isCapes = role === 'capes'
  const isStaff = role === 'suporte' || role === 'coordenador' || role === 'auxiliar'
  const isDocente = role === 'docente'
  // Flag geral para saber se a tabela/página deve exibir coluna de ações
  const hasActionsColumn =
    !isCapes &&
    !(ocultarAcoesParaDocente && isDocente) &&
    (isStaff || isDocente || Boolean(renderCustomActions))
  const canDelete = !isCapes && (role === 'suporte' || role === 'coordenador')
  const PER_PAGE = 20

  useEffect(() => {
    fields.forEach((field) => {
      if (field.optionsLoader) {
        field.optionsLoader().then((opts) => {
          setFieldOptions((prev) => ({ ...prev, [field.key]: opts }))
        })
      }
    })
  }, [fields])

  const filtered = useMemo(() => {
    const termo = searchTerm
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()

    const base = filtroExtra ? data.filter(filtroExtra) : data

    if (!termo) return base

    const normalizar = (val: any): string => {
      if (val === null || val === undefined) return ''
      return String(val)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
    }

    const termoDigitos = termo.replace(/\D/g, '')

    return base.filter((item) => {
      // 1. Filtro customizado opcional
      if (customFilterItem && customFilterItem(item, termo, normalizar)) {
        return true
      }

      // 2. Chave principal de busca da página
      if (searchKey && normalizar(item[searchKey]).includes(termo)) {
        return true
      }

      // 2. Busca pelas colunas declaradas na tabela (valores diretos e renderizados)
      for (const col of columns) {
        const val = item[col.key as keyof T]
        if (val !== undefined && val !== null) {
          const valStr = normalizar(val)
          if (valStr.includes(termo)) return true

          // Se for CPF ou número formatado
          if (termoDigitos.length >= 3 && String(col.key).toLowerCase().includes('cpf')) {
            const cpfLimpo = String(val).replace(/\D/g, '')
            if (cpfLimpo.includes(termoDigitos)) return true
          }
        }

        // Se a coluna tiver render customizado que retorna string ou número
        if (col.render) {
          try {
            const rendered = col.render(item)
            if (typeof rendered === 'string' || typeof rendered === 'number') {
              if (normalizar(rendered).includes(termo)) return true
            }
          } catch {
            // ignora erro em render
          }
        }
      }

      // 3. Busca por campos comuns de entidade (nome, titulo, autores, orientador, coordenador, email, cpf)
      const itemAny = item as any
      const camposComuns = [
        itemAny.nome,
        itemAny.titulo,
        itemAny.titulo_trabalho,
        itemAny.evento,
        itemAny.autores,
        itemAny.orientador,
        itemAny.discente_nome,
        itemAny.nome_premiado,
        itemAny.instituicao,
        itemAny.email,
        itemAny.cpf,
        itemAny.tipo,
        itemAny.tipo_curso,
        itemAny.area,
        itemAny.codigo,
        itemAny.status,
        itemAny.classificacao,
        itemAny.orgao_fomento,
        itemAny.ano,
        itemAny.ano_semestre,
        itemAny.ano_ingresso,
        itemAny.ano_titulacao,
        itemAny.ano_conclusao,
        itemAny.data_ingresso,
        itemAny.inpi,
        itemAny.atuacao_profissional,
      ]

      for (const campo of camposComuns) {
        if (campo !== undefined && campo !== null) {
          if (normalizar(campo).includes(termo)) return true
          if (
            termoDigitos.length >= 3 &&
            typeof campo === 'string' &&
            campo.replace(/\D/g, '').includes(termoDigitos)
          ) {
            return true
          }
        }
      }

      return false
    })
  }, [data, searchTerm, searchKey, columns, customFilterItem, filtroExtra])
  // Mudou o filtro extra: volta à primeira página para não ficar numa página que não existe mais
  useEffect(() => {
    setPage(1)
  }, [filtroExtra])
  const totalPages = Math.ceil(filtered.length / PER_PAGE)
  const paginated = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const colCount = columns.length + (hasActionsColumn ? 1 : 0)

  // Tratamento do parâmetro ?destaque=<id> vindo de deep-link (ex: modal de docente)
  useEffect(() => {
    if (!destaqueParam || loading || data.length === 0) return
    if (jaProcessouDestaqueRef.current === destaqueParam) return

    const itemAlvo = data.find((item) => String(item.id) === String(destaqueParam))
    if (!itemAlvo) return

    jaProcessouDestaqueRef.current = destaqueParam

    // Limpa filtro de busca caso esteja ativo para garantir visibilidade
    setSearchTerm('')

    // Localiza a posição do registro na lista completa
    const index = data.findIndex((item) => String(item.id) === String(destaqueParam))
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
  }, [destaqueParam, loading, data, searchParams, setSearchParams])

  // Busca geral do header (`?busca=nome`): preenche o filtro da lista e limpa o parâmetro da URL
  useEffect(() => {
    const busca = searchParams.get('busca')
    if (busca === null) return
    setSearchTerm(busca)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('busca')
    setSearchParams(nextParams, { replace: true })
  }, [searchParams, setSearchParams])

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
      // Cabeçalho sticky costuma ter ~40-48px de altura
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

  const handleOpen = (item?: T) => {
    setEditingId(item?.id ?? null)
    setFormData(
      item ? (prepararFormularioEdicao ? prepararFormularioEdicao(item) : { ...item }) : emptyForm,
    )
    setIsDialogOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    if (formData.link_comprovacao) {
      try {
        new URL(formData.link_comprovacao)
      } catch {
        toast.error('Link de comprovação inválido. Use uma URL válida.')
        setSubmitting(false)
        return
      }
    }
    let submitData = { ...formData }
    delete (submitData as any).id
    if (transformSubmitData) {
      submitData = transformSubmitData(submitData, editingId)
    }
    // D-28: campos de ano guardam só o ano (valor antigo com dia/mês é convertido ao salvar)
    submitData = normalizarCamposAno(
      submitData,
      fields.filter((f) => f.type === 'year').map((f) => f.key),
    )
    // D-29: campos de mês/ano guardam AAAA-MM (só ano vira fevereiro; dia é descartado)
    submitData = normalizarCamposMesAno(
      submitData,
      fields.filter((f) => f.type === 'month').map((f) => f.key),
    )
    // Converter campos com ID vazio em null para respeitar foreign keys no Supabase
    for (const key of Object.keys(submitData)) {
      if (
        (key.endsWith('_id') || key === 'ano_titulacao') &&
        (submitData[key] === '' || submitData[key] === undefined)
      ) {
        submitData[key] = null
      } else if (key.endsWith('_id') && submitData[key] !== null) {
        const parsed = Number(submitData[key])
        if (!isNaN(parsed)) submitData[key] = parsed
      }
    }
    for (const chave of camposVaziosComoNulo ?? []) {
      if (submitData[chave] === '' || submitData[chave] === undefined) submitData[chave] = null
    }
    if (typeof submitData.cpf === 'string') {
      submitData.cpf = submitData.cpf.replace(/\D/g, '')
    }
    if (typeof submitData.siape === 'string') {
      submitData.siape = submitData.siape.replace(/\D/g, '')
    }
    try {
      if (editingId) {
        await update(editingId, submitData as any)
        toast.success(`${entityName} atualizado`)
        registrarLog({
          acao: 'editar',
          entidade: entityName.toLowerCase(),
          entidade_id: editingId,
          detalhes: {
            nome: submitData.nome || submitData.titulo || '',
            resumo: `Edição em ${entityName}`,
          },
        })
      } else {
        await create(submitData as any)
        toast.success(`${entityName} adicionado`)
        registrarLog({
          acao: 'criar',
          entidade: entityName.toLowerCase(),
          detalhes: {
            nome: submitData.nome || submitData.titulo || '',
            resumo: `Criação em ${entityName}`,
          },
        })
      }
      setIsDialogOpen(false)
    } catch (err) {
      // Regra de negócio explica o motivo; qualquer outro erro mantém a mensagem genérica
      toast.error(err instanceof ErroDeValidacao ? err.message : 'Erro ao salvar')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number | string) => {
    try {
      await remove(id)
      toast.success(`${entityName} removido com sucesso`)
      registrarLog({
        acao: 'excluir',
        entidade: entityName.toLowerCase(),
        entidade_id: id,
        detalhes: {
          resumo: `Exclusão de ${entityName} ID ${id}`,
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
      {/* Bloco de Título e Filtros (shrink-0, fora da área rolável) */}
      <div className="shrink-0 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            {icon}
            <span>{title}</span>
          </h1>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <Input
              placeholder="Buscar..."
              className="pl-9 bg-white border-slate-200 h-9 text-sm"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
            />
          </div>
          {printModule && (
            <Button
              variant="outline"
              onClick={() =>
                navigate(`/imprimir/${printModule}${printQuery ? `?${printQuery}` : ''}`)
              }
              className="gap-2 shrink-0 bg-white h-9 px-3.5"
              title="Versão para Impressão / Exportar PDF"
            >
              <Printer className="h-4 w-4 text-slate-600" />
              <span className="hidden sm:inline">Imprimir / PDF</span>
            </Button>
          )}
          {canCreate && (
            <Button onClick={() => handleOpen()} className="gap-2 shrink-0 h-9 px-4">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Novo {entityName}</span>
            </Button>
          )}
        </div>
      </div>

      {toolbarExtra && <div className="shrink-0">{toolbarExtra}</div>}

      {/* Moldura estilo Supabase: contêiner flex-1 min-h-0 com tabela rolável e paginação colada na base */}
      <div className="flex flex-col flex-1 min-h-0 rounded-lg border border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-sm overflow-hidden">
        {/* Contêiner da tabela: overflow-y-auto, overflow-x-auto com barra horizontal nativa oculta (substituída pela FrameHorizontalScrollbar) */}
        <div
          ref={tableContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto table-scroll-container"
        >
          <Table>
            <TableHeader
              className={
                tableHeaderClassName ??
                'bg-[#e9effc] dark:bg-neutral-900/90 sticky top-0 z-10 backdrop-blur-xs'
              }
            >
              <TableRow className={tableHeaderRowClassName ?? 'bg-[#e9effc] hover:bg-[#e9effc]'}>
                {columns.map((col) => (
                  <TableHead
                    key={String(col.key)}
                    className={cn(
                      'text-left whitespace-nowrap font-semibold text-slate-700 dark:text-neutral-200 bg-[#e9effc]',
                      col.headerClassName,
                      col.className,
                      '!text-left !whitespace-nowrap',
                    )}
                  >
                    {col.label}
                  </TableHead>
                ))}
                {hasActionsColumn && (
                  <TableHead
                    className={cn(
                      'text-left whitespace-nowrap font-semibold text-slate-700 dark:text-neutral-200 bg-[#e9effc]',
                      actionsHeaderClassName,
                      '!text-left !whitespace-nowrap',
                    )}
                  >
                    Ações
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} className="h-14">
                    {Array.from({ length: colCount }).map((_, j) => (
                      <TableCell key={j} className="py-3">
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : paginated.length > 0 ? (
                paginated.map((item) => {
                  const ctx = getContextoItem ? getContextoItem(item) : undefined
                  const canEditThisItem = podeEditarRegistro(
                    role,
                    docenteIdLogado,
                    tabelaEfetiva,
                    item,
                    ctx,
                  )
                  const canDeleteThisItem = podeExcluirRegistro(
                    role,
                    docenteIdLogado,
                    tabelaEfetiva,
                    item,
                    ctx,
                  )

                  const estaDestaque = destaqueId !== null && String(item.id) === String(destaqueId)

                  return (
                    <TableRow
                      key={item.id}
                      data-item-id={String(item.id)}
                      className={cn(
                        'hover:bg-slate-50/50 dark:hover:bg-neutral-800/50 transition-colors',
                        estaDestaque && 'linha-destacada-fade bg-amber-100/90 dark:bg-amber-950/60',
                      )}
                    >
                      {columns.map((col) => {
                        const chave = String(col.key).toLowerCase()
                        const val = item[col.key]

                        let conteudo: React.ReactNode
                        if (col.render) {
                          conteudo = col.render(item)
                        } else if (chave.includes('cpf') && val) {
                          conteudo = formatarCpf(String(val))
                        } else if (val === null || val === undefined || val === '') {
                          conteudo = '-'
                        } else if (
                          typeof val === 'string' &&
                          !chave.includes('email') &&
                          !chave.includes('cpf') &&
                          !chave.includes('ano') &&
                          !chave.includes('data') &&
                          !chave.includes('url') &&
                          !chave.includes('link') &&
                          !chave.includes('id') &&
                          !chave.includes('doi') &&
                          !chave.includes('qualis') &&
                          !chave.includes('status')
                        ) {
                          // Campos correlatos a títulos, nomes, instituições, periódicos, editais
                          conteudo = toTitleCase(val)
                        } else {
                          conteudo = String(val)
                        }

                        return (
                          <TableCell key={String(col.key)} className={col.className}>
                            {conteudo}
                          </TableCell>
                        )
                      })}
                      {hasActionsColumn && (
                        <TableCell className={actionsHeaderClassName ?? 'text-center'}>
                          {renderCustomActions ? (
                            renderCustomActions(item, {
                              openEdit: () => handleOpen(item),
                              openDelete: () => setIdParaExcluir(item.id),
                              canEditItem: canEditThisItem,
                              canDeleteItem: canDeleteThisItem,
                            })
                          ) : (
                            <div className="flex items-center justify-center gap-2">
                              {canEditThisItem && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleOpen(item)}
                                  className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10 shrink-0"
                                  title="Editar"
                                >
                                  <Edit className="h-4 w-4 text-primary" />
                                </Button>
                              )}
                              {canDeleteThisItem && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50 shrink-0"
                                  onClick={() => setIdParaExcluir(item.id)}
                                  title="Excluir"
                                >
                                  <Trash2 className="h-4 w-4 text-red-600" />
                                </Button>
                              )}
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={colCount} className="h-32 text-center text-slate-500">
                    Nenhum registro encontrado.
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
      {isDialogOpen && (
        <CrudFormDialog
          open={isDialogOpen}
          onOpenChange={setIsDialogOpen}
          editingId={editingId !== null ? String(editingId) : null}
          fields={fields}
          formData={formData}
          setFormData={setFormData}
          fieldOptions={fieldOptions}
          onSubmit={handleSubmit}
          submitting={submitting}
          entityName={entityName}
          headerActions={formHeaderActions}
        />
      )}

      {/* Modal de confirmação antes de excluir */}
      <AlertDialog
        open={idParaExcluir !== null}
        onOpenChange={(open) => {
          if (!open) setIdParaExcluir(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar exclusão de {entityName}</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza de que deseja remover este registro de {entityName.toLowerCase()}? Esta
              ação não pode ser desfeita.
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
    </div>
  )
}

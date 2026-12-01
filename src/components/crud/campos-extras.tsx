/**
 * Campos reutilizáveis dos formulários (H-31): comprovante em PDF e vínculos com projeto e linha de
 * pesquisa. Usados no `fields` do CrudPage das telas de produção e difusão.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, FileText, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import type { FieldDef } from '@/components/crud/types'
import { uploadComprovanteProjeto } from '@/lib/storage/comprovantes-projetos'
import {
  projetosPesquisaService,
  listarParticipacoesProjetos,
  type ParticipacaoProjeto,
} from '@/services/projetos-pesquisa'
import { useAuth } from '@/hooks/use-auth'
import { projetosParaVinculo } from '@/lib/projetos/visibilidade'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { ProjetoPesquisa } from '@/types/database'
import { linhasPesquisaService } from '@/services/linhas-pesquisa'

interface CampoComprovanteProps {
  formData: Record<string, any>
  setFormData: React.Dispatch<React.SetStateAction<Record<string, any>>>
  submitting: boolean
  /** Pasta no bucket privado (`eventos`, `premiacoes`...). */
  pasta: string
  rotulo: string
}

function CampoComprovantePdf({
  formData,
  setFormData,
  submitting,
  pasta,
  rotulo,
}: CampoComprovanteProps) {
  const [enviando, setEnviando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const aoSelecionar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0]
    if (!arquivo) return
    if (!arquivo.name.toLowerCase().endsWith('.pdf')) {
      toast.error('O comprovante deve ser um arquivo PDF (.pdf).')
      return
    }
    setEnviando(true)
    try {
      const res = await uploadComprovanteProjeto(formData.id || 'novo', arquivo, undefined, pasta)
      setFormData((prev) => ({ ...prev, comprovante_url: res.url }))
      toast.success('Comprovante anexado.')
    } catch (err: any) {
      toast.error(`Erro ao anexar o comprovante: ${err?.message || 'falha no envio'}`)
    } finally {
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const url: string = formData.comprovante_url || ''
  return (
    <div className="space-y-2 p-3 bg-slate-50/80 rounded-lg border border-slate-200">
      <Label className="text-xs font-semibold text-slate-800 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-primary" aria-hidden />
          {rotulo}
        </span>
        {url && (
          <Badge
            variant="outline"
            className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px]"
          >
            Anexado
          </Badge>
        )}
      </Label>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        aria-label={rotulo}
        onChange={aoSelecionar}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={enviando || submitting}
          onClick={() => inputRef.current?.click()}
          className="gap-1.5 h-8 text-xs bg-white"
        >
          <Upload className="h-3.5 w-3.5 text-primary" aria-hidden />
          {enviando ? 'Enviando…' : url ? 'Substituir PDF' : 'Anexar PDF'}
        </Button>
        {url && (
          <>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-primary font-medium hover:underline px-2 py-1 bg-white rounded border border-slate-200"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Ver comprovante
            </a>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setFormData((prev) => ({ ...prev, comprovante_url: '' }))}
              className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            >
              Remover anexo
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

/** Campo de comprovante em PDF (coluna `comprovante_url`), guardado no bucket privado. */
export function campoComprovantePdf(pasta: string, rotulo = 'Comprovante (PDF)'): FieldDef {
  return {
    key: 'comprovante_url',
    label: rotulo,
    type: 'text',
    customRender: (props) => <CampoComprovantePdf {...props} pasta={pasta} rotulo={rotulo} />,
  }
}

const SEM_VINCULO = { value: '', label: '— Sem vínculo —' }

export async function carregarOpcoesProjetos(): Promise<{ value: string; label: string }[]> {
  const projetos = await projetosPesquisaService.list()
  return [
    SEM_VINCULO,
    ...[...projetos]
      .sort((a, b) => String(a.titulo).localeCompare(String(b.titulo), 'pt-BR'))
      .map((p) => ({
        value: String(p.id),
        label: p.titulo.length > 80 ? `${p.titulo.slice(0, 80)}…` : p.titulo,
      })),
  ]
}

export async function carregarOpcoesLinhas(): Promise<{ value: string; label: string }[]> {
  const linhas = await linhasPesquisaService.list()
  return [
    SEM_VINCULO,
    ...[...linhas]
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
      .map((l) => ({ value: String(l.id), label: l.nome })),
  ]
}

export function campoProjetoVinculado(): FieldDef {
  return {
    key: 'projeto_id',
    label: 'Projeto de pesquisa vinculado',
    type: 'select',
    optionsLoader: carregarOpcoesProjetos,
    placeholder: 'Selecione o projeto...',
    helperText: 'Opcional: projeto (individual ou institucional) a que este registro pertence',
  }
}

export function campoLinhaVinculada(): FieldDef {
  return {
    key: 'linha_pesquisa_id',
    label: 'Linha de pesquisa vinculada',
    type: 'select',
    optionsLoader: carregarOpcoesLinhas,
    placeholder: 'Selecione a linha de pesquisa...',
    helperText: 'Opcional: linha de pesquisa do programa a que este registro se liga',
  }
}

/** Ids de docente guardados no formulário (valor único, lista ou vazio). */
function idsDeDocentes(formData: Record<string, any>, chaves: string[]): number[] {
  const ids: number[] = []
  for (const chave of chaves) {
    const v = formData[chave]
    const lista = Array.isArray(v) ? v : v === null || v === undefined || v === '' ? [] : [v]
    for (const item of lista) {
      const n = Number(item)
      if (Number.isFinite(n) && n > 0) ids.push(n)
    }
  }
  return ids
}

interface CampoProjetoDoDocenteProps {
  formData: Record<string, any>
  setFormData: React.Dispatch<React.SetStateAction<Record<string, any>>>
  submitting: boolean
  /** Chaves do formulário que guardam os docentes do registro (autor, orientador...). */
  chavesDocentes: string[]
}

/**
 * Projeto vinculado só com os projetos que interessam (H-34): o docente vê os que coordena ou em que
 * participa e os dos demais docentes do registro; a coordenação vê todos, com esses primeiro. O
 * projeto já gravado no registro sempre aparece.
 */
function CampoProjetoDoDocente({
  formData,
  setFormData,
  submitting,
  chavesDocentes,
}: CampoProjetoDoDocenteProps) {
  const { role, profile } = useAuth()
  const [projetos, setProjetos] = useState<ProjetoPesquisa[]>([])
  const [participacoes, setParticipacoes] = useState<ParticipacaoProjeto[]>([])

  useEffect(() => {
    projetosPesquisaService
      .list()
      .then(setProjetos)
      .catch(() => setProjetos([]))
    listarParticipacoesProjetos()
      .then(setParticipacoes)
      .catch(() => setParticipacoes([]))
  }, [])

  const docentesIds = [profile?.docente_id, ...idsDeDocentes(formData, chavesDocentes)]
  const chaveDocentes = docentesIds.join(',')
  const projetoAtualId = formData.projeto_id ? Number(formData.projeto_id) : null
  const opcoes = useMemo(
    () =>
      projetosParaVinculo(projetos, {
        docentesIds,
        participacoes,
        projetoAtualId,
        restringir: role === 'docente',
      }),
    // `chaveDocentes` representa `docentesIds` (a lista é recriada a cada render)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projetos, participacoes, chaveDocentes, projetoAtualId, role],
  )

  const valor = formData.projeto_id ? String(formData.projeto_id) : '__none__'
  return (
    <>
      <Label htmlFor="projeto_id" className="text-xs font-medium text-slate-700">
        Projeto de pesquisa vinculado
      </Label>
      <Select
        value={valor}
        disabled={submitting}
        onValueChange={(v) =>
          setFormData((prev) => ({ ...prev, projeto_id: v === '__none__' ? '' : v }))
        }
      >
        <SelectTrigger id="projeto_id" className="bg-white h-9 text-sm">
          <SelectValue placeholder="Selecione o projeto..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">— Sem vínculo —</SelectItem>
          {opcoes.map((p) => (
            <SelectItem key={p.id} value={String(p.id)}>
              {p.titulo.length > 80 ? `${p.titulo.slice(0, 80)}…` : p.titulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-slate-500">
        Opcional. Aparecem os seus projetos e os dos docentes deste registro.
      </p>
    </>
  )
}

/**
 * Campo de projeto vinculado que acompanha os docentes do registro (H-34). Use nas telas em que o
 * docente cria registros: informe as chaves do formulário que guardam o(s) docente(s) do registro.
 */
export function campoProjetoVinculadoDoDocente(chavesDocentes: string[]): FieldDef {
  return {
    key: 'projeto_id',
    label: 'Projeto de pesquisa vinculado',
    type: 'select',
    customRender: (props) => <CampoProjetoDoDocente {...props} chavesDocentes={chavesDocentes} />,
  }
}

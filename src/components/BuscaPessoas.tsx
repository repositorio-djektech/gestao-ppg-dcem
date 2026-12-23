import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { GraduationCap, Microscope, Search, Users } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { buscarPessoas, rotaDaPessoa, type PessoaBusca } from '@/lib/busca/pessoas'
import { carregarPessoasParaBusca } from '@/services/busca-pessoas'

/**
 * Busca geral do header: pesquisa docentes e discentes pelo nome e abre o cadastro da pessoa já
 * filtrado. A lista de nomes é carregada na primeira vez que o campo recebe foco.
 */
export function BuscaPessoas() {
  const navigate = useNavigate()
  const [termo, setTermo] = useState('')
  const [aberto, setAberto] = useState(false)
  const [pessoas, setPessoas] = useState<PessoaBusca[] | null>(null)
  const [erro, setErro] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const carregandoRef = useRef(false)
  const raizRef = useRef<HTMLDivElement>(null)

  const resultados = useMemo(() => buscarPessoas(pessoas ?? [], termo), [pessoas, termo])
  const buscando = termo.trim().length >= 2

  const carregar = () => {
    if (pessoas || carregandoRef.current) return
    carregandoRef.current = true
    carregarPessoasParaBusca()
      .then((lista) => {
        setPessoas(lista)
        setErro(false)
      })
      .catch(() => setErro(true))
      .finally(() => {
        carregandoRef.current = false
      })
  }

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (raizRef.current && !raizRef.current.contains(e.target as Node)) setAberto(false)
    }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [])

  const escolher = (pessoa: PessoaBusca) => {
    setAberto(false)
    setTermo('')
    navigate(rotaDaPessoa(pessoa))
  }

  const aoTeclar = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setAberto(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAberto(true)
      setAtivo((i) => Math.min(i + 1, Math.max(resultados.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAtivo((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && resultados[ativo]) {
      e.preventDefault()
      escolher(resultados[ativo])
    }
  }

  return (
    <div
      ref={raizRef}
      className="flex items-center relative w-full max-w-[200px] sm:max-w-xs md:max-w-sm"
    >
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
      <Input
        type="search"
        role="combobox"
        aria-expanded={aberto && buscando}
        aria-controls="busca-pessoas-lista"
        aria-label="Pesquisar discentes ou docentes"
        placeholder="Pesquisar discentes ou docentes"
        title="Pesquise por discentes ou docentes pelo nome"
        autoComplete="off"
        value={termo}
        onFocus={() => {
          carregar()
          setAberto(true)
        }}
        onChange={(e) => {
          carregar()
          setTermo(e.target.value)
          setAtivo(0)
          setAberto(true)
        }}
        onKeyDown={aoTeclar}
        className="w-full bg-slate-50 dark:bg-neutral-800 pl-9 rounded-full border-slate-200 dark:border-neutral-700 focus-visible:ring-primary/20 text-sm h-9"
      />
      {aberto && buscando && (
        <ul
          id="busca-pessoas-lista"
          role="listbox"
          className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-80 min-w-[16rem] overflow-y-auto rounded-lg border border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 py-1 shadow-lg"
        >
          {resultados.map((p, i) => (
            <li
              key={`${p.tipo}-${p.id}`}
              role="option"
              aria-selected={i === ativo}
              onMouseEnter={() => setAtivo(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                escolher(p)
              }}
              className={cn(
                'flex items-center gap-2 px-3 py-2 text-sm cursor-pointer',
                i === ativo ? 'bg-primary/10 text-primary' : 'text-slate-700 dark:text-neutral-200',
              )}
            >
              {p.tipo === 'docente' ? (
                <GraduationCap className="h-4 w-4 shrink-0" />
              ) : p.tipo === 'pesquisador' ? (
                <Microscope className="h-4 w-4 shrink-0" />
              ) : (
                <Users className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate flex-1">{p.nome}</span>
              <span className="text-[10px] uppercase tracking-wide text-slate-400 shrink-0">
                {p.tipo === 'docente'
                  ? 'Docente'
                  : p.tipo === 'pesquisador'
                    ? 'Pesquisador'
                    : 'Discente'}
              </span>
            </li>
          ))}
          {resultados.length === 0 && (
            <li className="px-3 py-2 text-sm text-slate-500">
              {erro
                ? 'Não foi possível carregar a lista de pessoas.'
                : pessoas
                  ? 'Nenhum docente ou discente encontrado.'
                  : 'Carregando...'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

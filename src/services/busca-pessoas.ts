import { supabase } from '@/lib/supabase/client'
import type { PessoaBusca } from '@/lib/busca/pessoas'

/** Nomes de docentes e discentes para a busca geral do header (a RLS já limita o que cada perfil vê). */
export async function carregarPessoasParaBusca(): Promise<PessoaBusca[]> {
  const [docentes, discentes, pesquisadores] = await Promise.all([
    supabase.from('docentes').select('id, nome'),
    supabase.from('discentes').select('id, nome'),
    // Pesquisadores (D-55) entram na busca; se a leitura falhar, a busca segue sem eles
    (supabase.from as any)('pesquisadores').select('id, nome'),
  ])
  if (docentes.error) throw docentes.error
  if (discentes.error) throw discentes.error
  const lista = (linhas: unknown, tipo: PessoaBusca['tipo']): PessoaBusca[] =>
    ((linhas ?? []) as Array<{ id: number; nome: string | null }>)
      .filter((l) => l.nome)
      .map((l) => ({ id: Number(l.id), nome: String(l.nome), tipo }))
  return [
    ...lista(docentes.data, 'docente'),
    ...lista(discentes.data, 'discente'),
    ...(pesquisadores.error ? [] : lista(pesquisadores.data, 'pesquisador')),
  ]
}

import { supabase } from '@/lib/supabase/client'
import { createCrudService } from '@/services/crud'
import type { Docente } from '@/types/database'
import { ordenarPorNome } from '@/lib/ordenacao'
import {
  CAMPOS_PESSOAIS_DOCENTE,
  gravarDadosDocente,
  lerDadosDocentes,
  mesclarDocente,
  separarDadosPessoais,
} from '@/services/dados-pessoais'

const baseDocentesService = createCrudService<Docente>({
  table: 'docentes',
  orderBy: 'nome',
  ascending: true,
})

export interface ResultadoExclusaoDocenteCascade {
  sucesso: boolean
  mensagem: string
  teve_usuario_vinculado?: boolean
}

export const docentesService = {
  ...baseDocentesService,
  /**
   * Docentes em ordem alfabética em português (ignora acento e maiúscula), P-35. CPF, e-mail e
   * SIAPE vêm da tabela de dados pessoais (D-49): quem não pode lê-los recebe campo vazio.
   */
  async list(): Promise<Docente[]> {
    const [docentes, dados] = await Promise.all([baseDocentesService.list(), lerDadosDocentes()])
    return ordenarPorNome(docentes.map((d) => mesclarDocente(d, dados.get(Number(d.id)))))
  },
  async getById(id: number | string): Promise<Docente | null> {
    const docente = await baseDocentesService.getById(id)
    if (!docente) return docente
    const dados = await lerDadosDocentes([id])
    return mesclarDocente(docente, dados.get(Number(id)))
  },
  /** Grava o docente e, em separado, CPF, e-mail e SIAPE na tabela de dados pessoais. */
  async create(item: Partial<Docente>): Promise<Docente> {
    const { base, pessoal } = separarDadosPessoais(item, CAMPOS_PESSOAIS_DOCENTE)
    const criado = await baseDocentesService.create(base)
    if (pessoal) await gravarDadosDocente(criado.id, pessoal)
    const dados = await lerDadosDocentes([criado.id])
    return mesclarDocente(criado, dados.get(Number(criado.id)))
  },
  async update(id: number | string, item: Partial<Docente>): Promise<Docente> {
    const { base, pessoal } = separarDadosPessoais(item, CAMPOS_PESSOAIS_DOCENTE)
    const atualizado =
      Object.keys(base).length > 0
        ? await baseDocentesService.update(id, base)
        : await baseDocentesService.getById(id)
    if (pessoal) await gravarDadosDocente(id, pessoal)
    const dados = await lerDadosDocentes([id])
    return mesclarDocente(atualizado as Docente, dados.get(Number(id)))
  },
  /**
   * Exclui um docente em cascata via Edge Function `admin-usuarios`:
   * - Exclui o docente de public.docentes
   * - Se houver profile e usuário em auth.users vinculados, exclui o usuário do auth e o profile em cascata
   * - Se não houver usuário/perfil vinculado, remove apenas a linha de docentes
   */
  async excluirDocenteEmCascata(
    docenteId: number | string,
  ): Promise<ResultadoExclusaoDocenteCascade> {
    const { data, error } = await supabase.functions.invoke('admin-usuarios', {
      body: {
        acao: 'excluir-docente',
        docenteId: Number(docenteId),
      },
    })

    if (error) {
      console.error('Erro ao invocar edge function admin-usuarios (excluir-docente):', error)
      throw new Error(
        error.message || 'Falha na comunicação com o servidor para excluir o docente em cascata.',
      )
    }

    if (!data?.sucesso) {
      throw new Error(data?.mensagem || 'Falha ao excluir docente.')
    }

    return data
  },
}

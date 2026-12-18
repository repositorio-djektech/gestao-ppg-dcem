import { createCrudService } from '@/services/crud'
import {
  CAMPOS_PESSOAIS_DISCENTE,
  gravarDadosDiscente,
  lerDadosDiscentes,
  mesclarDiscente,
  separarDadosPessoais,
} from '@/services/dados-pessoais'
import type { Discente } from '@/types/database'

const baseDiscentesService = createCrudService<Discente>({
  table: 'discentes',
  orderBy: 'nome',
  ascending: true,
})

/**
 * Discentes com o CPF vindo da tabela de dados pessoais (D-49): a gestão lê todos, o orientador lê
 * os seus e os demais recebem vazio. `cpf_informado` (aberto) diz se há CPF cadastrado.
 */
export const discentesService = {
  ...baseDiscentesService,
  async list(): Promise<Discente[]> {
    const [discentes, dados] = await Promise.all([baseDiscentesService.list(), lerDadosDiscentes()])
    return discentes.map((d) => mesclarDiscente(d, dados.get(Number(d.id))))
  },
  async getById(id: number | string): Promise<Discente | null> {
    const discente = await baseDiscentesService.getById(id)
    if (!discente) return discente
    const dados = await lerDadosDiscentes([id])
    return mesclarDiscente(discente, dados.get(Number(id)))
  },
  async create(item: Partial<Discente>): Promise<Discente> {
    const { base, pessoal } = separarDadosPessoais(item, CAMPOS_PESSOAIS_DISCENTE)
    const criado = await baseDiscentesService.create(base)
    if (pessoal) await gravarDadosDiscente(criado.id, pessoal)
    const dados = await lerDadosDiscentes([criado.id])
    return mesclarDiscente(criado, dados.get(Number(criado.id)))
  },
  async update(id: number | string, item: Partial<Discente>): Promise<Discente> {
    const { base, pessoal } = separarDadosPessoais(item, CAMPOS_PESSOAIS_DISCENTE)
    const atualizado =
      Object.keys(base).length > 0
        ? await baseDiscentesService.update(id, base)
        : await baseDiscentesService.getById(id)
    if (pessoal) await gravarDadosDiscente(id, pessoal)
    const dados = await lerDadosDiscentes([id])
    return mesclarDiscente(atualizado as Discente, dados.get(Number(id)))
  },
}

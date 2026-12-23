import { supabase } from '@/lib/supabase/client'
import type { RelatorioLacunasResposta } from '@/lib/lacunas/types'
import { consolidarRelatorioLacunas } from '@/lib/lacunas/regras'
import { filtrarDadosLacunasParaDocente } from '@/lib/lacunas/escopo-docente'
import type {
  Docente,
  Discente,
  Publicacao,
  Orientacao,
  ProjetoPesquisa,
  Evento,
  Mobilidade,
  Patente,
  Premicao as Premiacao,
  ProducaoTecnica,
} from '@/types/database'

export interface ObterRelatorioLacunasOpcoes {
  /** Injeção de invoker para testes unitários */
  invokeFn?: (functionName: string, options?: { body?: any }) => Promise<{ data: any; error: any }>
  /** Força execução local direta contra o Supabase (fallback/offline) */
  executarLocal?: boolean
  /**
   * Visão restrita do docente (D-25): consolida só os dados deste docente. `null` = docente sem
   * cadastro vinculado (relatório vazio). `undefined` = sem restrição. A Edge Function calcula
   * tudo e não dá para filtrar o resultado por dono, então a restrição usa o caminho local.
   */
  restringirAoDocenteId?: number | null
}

export interface ResultadoRelatorioLacunas {
  sucesso: boolean
  dados?: RelatorioLacunasResposta
  mensagemErro?: string
  origem?: 'edge_function' | 'local_fallback'
}

/**
 * Obtém o relatório consolidado de lacunas de preenchimento.
 * Tenta primariamente a Edge Function `relatorio-lacunas`.
 * Em caso de indisponibilidade de edge functions, provê fallback transparente
 * executando as mesmas regras TypeScript sobre as tabelas via Supabase client.
 */
export async function obterRelatorioLacunas(
  opcoes: ObterRelatorioLacunasOpcoes = {},
): Promise<ResultadoRelatorioLacunas> {
  const { invokeFn, executarLocal, restringirAoDocenteId } = opcoes
  const restringir = restringirAoDocenteId !== undefined

  if (!executarLocal && !restringir) {
    try {
      const invoker = invokeFn ?? supabase.functions.invoke.bind(supabase.functions)
      const { data, error } = await invoker('relatorio-lacunas', {
        body: {},
      })

      if (!error && data && Array.isArray(data.resumo) && Array.isArray(data.lacunas)) {
        return {
          sucesso: true,
          dados: data as RelatorioLacunasResposta,
          origem: 'edge_function',
        }
      }

      if (error) {
        console.warn(
          '[obterRelatorioLacunas] Falha ao invocar edge function relatorio-lacunas, tentando fallback local:',
          error.message,
        )
      }
    } catch (edgeErr: any) {
      console.warn(
        '[obterRelatorioLacunas] Exceção na edge function, recorrendo ao fallback local:',
        edgeErr?.message,
      )
    }
  }

  // Fallback seguro usando client padrão do Supabase para todas as 11 tabelas
  try {
    const [
      docentesRes,
      discentesRes,
      publicacoesRes,
      orientacoesRes,
      projetosRes,
      eventosRes,
      mobilidadeRes,
      patentesRes,
      premiacoesRes,
      producaoTecnicaRes,
      docentesLinhasRes,
      projetosParticipantesRes,
      projetosDiscentesRes,
      publicacoesDocentesRes,
    ] = await Promise.all([
      supabase
        .from('docentes')
        .select(
          'id, nome, categoria, scopus_id, openalex_id, id_lattes, indice_h, bolsa_cnpq, jdp, jdp_desde, ano_doutorado, licenca',
        )
        .order('nome', { ascending: true }),
      supabase
        .from('discentes')
        .select(
          'id, nome, cpf_informado, data_ingresso, ano_conclusao, tipo_curso, status, link_lattes, link_comprovacao, observacoes, docente_orientador_id, projeto_id',
        )
        .order('nome', { ascending: true }),
      supabase
        .from('publicacoes')
        .select(
          'id, titulo, autores, periodico, ano, doi, fator_impacto_jcr, justificativa, link_comprovacao, observacoes',
        )
        .order('ano', { ascending: false }),
      supabase
        .from('orientacoes')
        .select(
          'id, tipo, inicio, fim, status, cancelado, flag_orientador_principal, docente_id, discente_id, pesquisador_id, link_comprovacao, observacoes',
        ),
      supabase
        .from('projetos_pesquisa')
        .select(
          'id, titulo, descricao, inicio, fim, financiamento, orgao_fomento, coordenador_id, link_comprovacao, observacoes',
        ),
      supabase
        .from('eventos')
        .select('id, docente, evento, local_data, papel, link_comprovacao, observacoes'),
      supabase
        .from('mobilidade_docente')
        .select(
          'id, tipo, nome, instituicao, periodo, modalidade, link, link_comprovacao, observacoes',
        ),
      supabase
        .from('patentes')
        .select('id, titulo, status, autores, inpi, link_comprovacao, observacoes'),
      supabase
        .from('premiacoes')
        .select('id, titulo, ano, nome_premiado, instituicao, link_comprovacao, observacoes'),
      supabase
        .from('producao_tecnica')
        .select('id, titulo, ano, autores, tipo, link_comprovacao, observacoes'),
      (supabase.from as any)('docentes_linhas').select('docente_id, linha_id'),
      (supabase.from as any)('projetos_participantes').select('projeto_id, docente_id'),
      (supabase.from as any)('projetos_discentes').select('projeto_id, discente_id'),
      (supabase.from as any)('publicacoes_docentes').select('publicacao_id, docente_id'),
    ])

    const erroEncontrado = [
      docentesRes.error,
      discentesRes.error,
      publicacoesRes.error,
      orientacoesRes.error,
      projetosRes.error,
      eventosRes.error,
      mobilidadeRes.error,
      patentesRes.error,
      premiacoesRes.error,
      producaoTecnicaRes.error,
      docentesLinhasRes.error,
      projetosParticipantesRes.error,
      projetosDiscentesRes.error,
      publicacoesDocentesRes.error,
    ].find(Boolean)

    if (erroEncontrado) {
      return {
        sucesso: false,
        mensagemErro: `Erro ao consultar tabelas para relatório de lacunas: ${erroEncontrado.message}`,
      }
    }

    const dadosBrutos = {
      docentes: (docentesRes.data || []) as unknown as Docente[],
      discentes: (discentesRes.data || []) as unknown as Discente[],
      publicacoes: (publicacoesRes.data || []) as unknown as Publicacao[],
      orientacoes: (orientacoesRes.data || []) as unknown as Orientacao[],
      projetos_pesquisa: (projetosRes.data || []) as unknown as ProjetoPesquisa[],
      eventos: (eventosRes.data || []) as unknown as Evento[],
      mobilidade_docente: (mobilidadeRes.data || []) as unknown as Mobilidade[],
      patentes: (patentesRes.data || []) as unknown as Patente[],
      premiacoes: (premiacoesRes.data || []) as unknown as Premiacao[],
      producao_tecnica: (producaoTecnicaRes.data || []) as unknown as ProducaoTecnica[],
      docentes_linhas: (docentesLinhasRes.data || []) as any[],
      projetos_participantes: (projetosParticipantesRes.data || []) as any[],
      projetos_discentes: (projetosDiscentesRes.data || []) as any[],
      publicacoes_docentes: (publicacoesDocentesRes.data || []) as any[],
    }
    const relatorio = consolidarRelatorioLacunas(
      restringir ? filtrarDadosLacunasParaDocente(dadosBrutos, restringirAoDocenteId) : dadosBrutos,
    )

    return {
      sucesso: true,
      dados: relatorio,
      origem: 'local_fallback',
    }
  } catch (err: any) {
    return {
      sucesso: false,
      mensagemErro: err?.message || 'Falha ao consolidar dados de lacunas.',
    }
  }
}

import { describe, it, expect, vi } from 'vitest'
import {
  gravarDocentes,
  gravarPublicacoes,
  gravarOrientacoes,
  gravarProjetosPesquisa,
  gravarPremiacoes,
  gravarProducaoTecnica,
  gravarPatentes,
  gravarEventos,
  gravarDisciplinas,
  gravarDadosLattes,
  converterLattesDocente,
  converterLattesPublicacao,
  converterLattesOrientacao,
  converterLattesProjeto,
  converterLattesPremiacao,
  converterLattesProducaoTecnica,
  converterLattesPatente,
  converterLattesEvento,
  type DocenteParaGravar,
  type PublicacaoParaGravar,
  type OrientacaoParaGravar,
  type ProjetoPesquisaParaGravar,
  type PremiacaoParaGravar,
  type ProducaoTecnicaParaGravar,
  type PatenteParaGravar,
  type EventoParaGravar,
  type SupabaseClientLike,
} from './gravar'
import type {
  LattesDocente,
  LattesPublicacao,
  LattesOrientacao,
  LattesProjeto,
  LattesPremiacao,
  LattesProducaoTecnica,
  LattesPatente,
  LattesEvento,
} from './types'

/**
 * Cria um mock completo em memória do cliente Supabase para todas as 8 tabelas + discentes.
 * Não acessa rede nem banco real.
 */
function createMockSupabaseClient(initialState?: {
  docentes?: Array<{ id: number; nome: string; id_lattes: string | null; [key: string]: unknown }>
  publicacoes?: Array<{ id: number; titulo: string; ano: number; [key: string]: unknown }>
  discentes?: Array<{ id: number; nome: string; link_lattes?: string; [key: string]: unknown }>
  orientacoes?: Array<{
    id: number
    docente_id?: number | null
    discente_id?: number | null
    tipo: string
    inicio: string
    [key: string]: unknown
  }>
  projetos_pesquisa?: Array<{ id: number; titulo: string; inicio: string; [key: string]: unknown }>
  premiacoes?: Array<{ id: number; titulo: string; ano?: number | null; [key: string]: unknown }>
  producao_tecnica?: Array<{
    id: number
    titulo: string
    ano?: number | null
    tipo: string
    [key: string]: unknown
  }>
  patentes?: Array<{
    id: number
    titulo: string
    inpi: string
    status: string
    [key: string]: unknown
  }>
  eventos?: Array<{
    id: number
    docente: string
    evento: string
    local_data: string
    papel: string
    [key: string]: unknown
  }>
  pesquisadores?: Array<{ id: number; nome: string; [key: string]: unknown }>
}) {
  let nextId = 500

  const database: Record<string, any[]> = {
    docentes: [...(initialState?.docentes || [])],
    publicacoes: [...(initialState?.publicacoes || [])],
    discentes: [...(initialState?.discentes || [])],
    orientacoes: [...(initialState?.orientacoes || [])],
    projetos_pesquisa: [...(initialState?.projetos_pesquisa || [])],
    premiacoes: [...(initialState?.premiacoes || [])],
    producao_tecnica: [...(initialState?.producao_tecnica || [])],
    patentes: [...(initialState?.patentes || [])],
    eventos: [...(initialState?.eventos || [])],
    pesquisadores: [...(initialState?.pesquisadores || [])],
  }

  const insertCalls: Record<string, any[]> = {
    docentes: [],
    publicacoes: [],
    discentes: [],
    orientacoes: [],
    projetos_pesquisa: [],
    premiacoes: [],
    producao_tecnica: [],
    patentes: [],
    eventos: [],
    pesquisadores: [],
  }

  const updateCalls: Record<string, any[]> = {
    docentes: [],
    publicacoes: [],
    discentes: [],
    orientacoes: [],
    projetos_pesquisa: [],
    premiacoes: [],
    producao_tecnica: [],
    patentes: [],
    eventos: [],
    pesquisadores: [],
  }

  const mockClient = {
    from: vi.fn((table: string) => {
      const store = database[table] || []
      return {
        select: vi.fn((_cols?: string) => {
          return Promise.resolve({
            data: store.map((item) => ({ ...item })),
            error: null,
          })
        }),
        insert: vi.fn((rows: Array<Record<string, unknown>>) => {
          insertCalls[table]?.push(...rows)
          const created = rows.map((r) => {
            const item = {
              id: ++nextId,
              ...r,
            }
            store.push(item)
            return item
          })
          return {
            select: vi.fn(() => ({
              single: vi.fn(() => Promise.resolve({ data: created[0], error: null })),
            })),
          }
        }),
        update: vi.fn((payload: Record<string, unknown>) => {
          return {
            eq: vi.fn((col: string, val: unknown) => {
              updateCalls[table]?.push({ payload, col, val })
              const target = store.find((item) => item[col] === val)
              if (target) {
                Object.assign(target, payload)
              }
              // Como o Supabase: a linha afetada vem no `.select()` (vazia = a RLS barrou)
              return Object.assign(Promise.resolve({ error: null }), {
                select: () =>
                  Promise.resolve({ data: target ? [{ id: target.id }] : [], error: null }),
              })
            }),
          }
        }),
      }
    }),
  }

  return {
    client: mockClient as unknown as SupabaseClientLike,
    database,
    insertCalls,
    updateCalls,
  }
}

describe('Serviço de Gravação Lattes - Subetapa 2A (Offline / Mocks)', () => {
  describe('Funções de conversão', () => {
    it('converte LattesOrientacao, LattesProjeto, Premiacao, ProducaoTecnica, Patente e Evento corretamente', () => {
      // 1. Orientação
      const ori: LattesOrientacao = {
        tipo: 'MESTRADO',
        orientando: 'Fulano de Tal',
        titulo_trabalho: 'Tese Teste',
        ano_inicio: 2022,
        ano_conclusao: 2024,
        situacao: 'CONCLUIDA',
        status: 'concluido',
        flag_orientador_principal: true,
        tipo_orientacao: 'ORIENTADOR_PRINCIPAL',
        instituicao: 'UFS',
        curso: 'DCEM',
      }
      const oriConv = converterLattesOrientacao(ori, { id_lattes: '123', nome: 'Prof Orientador' })
      expect(oriConv.tipo).toBe('Mestrado')
      expect(oriConv.status).toBe('concluido')
      expect(oriConv.discente_nome).toBe('Fulano de Tal')
      // O Lattes só traz o ano: vira fevereiro daquele ano (D-29)
      expect(oriConv.inicio).toBe('2022-02')
      expect(oriConv.fim).toBe('2024-02')
      expect(oriConv.docente_identificador).toBe('123')

      // 3. Projeto
      const proj: LattesProjeto = {
        nome: 'Desenvolvimento de Sensores',
        ano_inicio: 2022,
        ano_fim: 2025,
        situacao: 'EM_ANDAMENTO',
        financiadores: ['CNPq', 'FAPITEC'],
        responsavel: true,
      }
      const projConv = converterLattesProjeto(proj, { id_lattes: '123', nome: 'Prof' })
      expect(projConv.titulo).toBe('Desenvolvimento de Sensores')
      expect(projConv.inicio).toBe('2022-02')
      expect(projConv.fim).toBe('2025-02')
      expect(projConv.financiamento).toBe(true)
      expect(projConv.orgao_fomento).toBe('CNPq, FAPITEC')

      // 4. Premiação
      const prem: LattesPremiacao = {
        nome: 'Menção Honrosa',
        ano: 2023,
        entidade: 'CAPES',
      }
      const premConv = converterLattesPremiacao(prem, { nome: 'Prof Premiado' })
      expect(premConv.titulo).toBe('Menção Honrosa')
      expect(premConv.nome_premiado).toBe('Prof Premiado')
      expect(premConv.instituicao).toBe('CAPES')

      // 5. Produção Técnica
      const pt: LattesProducaoTecnica = {
        tipo: 'SOFTWARE',
        titulo: 'Simulador Termomecânico',
        ano: 2023,
        autores: 'Silva; Barreto',
      }
      const ptConv = converterLattesProducaoTecnica(pt)
      expect(ptConv.tipo).toBe('Software')
      expect(ptConv.titulo).toBe('Simulador Termomecânico')

      // 6. Patente
      const pat: LattesPatente = {
        titulo: 'Biopolímero Antimicrobiano',
        numero_registro: 'BR 10 2023 0005',
        ano_deposito: 2023,
      }
      const patConv = converterLattesPatente(pat)
      expect(patConv.status).toBe('Pendente')
      expect(patConv.inpi).toBe('BR 10 2023 0005')

      // 7. Evento
      const eve: LattesEvento = {
        nome: 'Encontro Nacional de Materiais',
        ano: 2024,
        cidade: 'Natal',
        tipo: 'TRABALHO',
      }
      const eveConv = converterLattesEvento(eve, { nome: 'Prof Ledjane' })
      expect(eveConv.evento).toBe('Encontro Nacional de Materiais')
      expect(eveConv.papel).toBe('Apresentador de Trabalho')
      expect(eveConv.docente).toBe('Prof Ledjane')
    })

    it('converte LattesDocente para DocenteParaGravar limpando id_lattes e nome', () => {
      const lattesDoc: LattesDocente = {
        id_lattes: '3104369029830651',
        nome_completo: 'Ledjane Silva Barreto',
      }
      const convertido = converterLattesDocente(lattesDoc)
      expect(convertido).toEqual({
        id_lattes: '3104369029830651',
        nome: 'Ledjane Silva Barreto',
      })
    })

    it('converte LattesPublicacao para PublicacaoParaGravar mapeando periodico, autores e doi', () => {
      const lattesPub: LattesPublicacao = {
        tipo: 'ARTIGO',
        titulo: 'Síntese de novos nanocompósitos',
        ano: 2023,
        veiculo: 'Journal of Materials Chemistry A',
        doi: '10.1039/c3ta12345a',
        autores: 'Silva, A. B.; Barreto, L. S.',
      }
      const convertido = converterLattesPublicacao(lattesPub)
      expect(convertido).toEqual({
        titulo: 'Síntese de Novos Nanocompósitos',
        autores: 'Silva, A. B.; Barreto, L. S.',
        periodico: 'Journal of Materials Chemistry A',
        ano: 2023,
        doi: '10.1039/c3ta12345a',
        link_comprovacao: '',
        observacoes: '',
      })
    })
  })

  describe('Gravação de docentes', () => {
    it('cenário 1: docente novo por id_lattes -> realiza INSERT', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 1, nome: 'Professor Existente', id_lattes: '1111222233334444' }],
      })

      const novosDocentes: DocenteParaGravar[] = [
        {
          id_lattes: '3104369029830651',
          nome: 'Ledjane Silva Barreto',
        },
      ]

      const resultado = await gravarDocentes(novosDocentes, mock.client)

      expect(resultado.contagem.inseridos).toBe(1)
      expect(resultado.contagem.atualizados).toBe(0)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(resultado.erros).toHaveLength(0)

      expect(mock.insertCalls.docentes).toHaveLength(1)
      expect(mock.updateCalls.docentes).toHaveLength(0)
      expect(mock.database.docentes.some((d) => d.id_lattes === '3104369029830651')).toBe(true)
    })

    it('cenário 2: docente existente por id_lattes -> realiza UPDATE (nome e campos)', async () => {
      const mock = createMockSupabaseClient({
        docentes: [
          {
            id: 42,
            nome: 'Ledjane S. Barreto (Nome Antigo)',
            id_lattes: '3104369029830651',
          },
        ],
      })

      const docenteAtualizado: DocenteParaGravar[] = [
        {
          id_lattes: '3104369029830651',
          nome: 'Ledjane Silva Barreto',
        },
      ]

      const resultado = await gravarDocentes(docenteAtualizado, mock.client)

      expect(resultado.contagem.inseridos).toBe(0)
      expect(resultado.contagem.atualizados).toBe(1)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(resultado.erros).toHaveLength(0)

      expect(mock.insertCalls.docentes).toHaveLength(0)
      expect(mock.updateCalls.docentes).toHaveLength(1)
      const alvo = mock.database.docentes.find((d) => d.id === 42)
      expect(alvo?.nome).toBe('Ledjane Silva Barreto')
    })

    it('cenário 3: id_lattes ausente -> casa por nome exato e realiza UPDATE', async () => {
      const mock = createMockSupabaseClient({
        docentes: [
          {
            id: 10,
            nome: 'Carlos Eduardo',
            id_lattes: null,
          },
        ],
      })

      const docenteSemId: DocenteParaGravar[] = [
        {
          id_lattes: null,
          nome: 'Carlos Eduardo',
        },
      ]

      const resultado = await gravarDocentes(docenteSemId, mock.client)

      expect(resultado.contagem.atualizados).toBe(1)
      expect(resultado.contagem.inseridos).toBe(0)
      expect(mock.insertCalls.docentes).toHaveLength(0)
      expect(mock.updateCalls.docentes).toHaveLength(1)
    })

    it('cenário 4: id_lattes ausente e nome não encontrado -> realiza INSERT', async () => {
      const mock = createMockSupabaseClient({
        docentes: [],
      })

      const docenteNovoSemId: DocenteParaGravar[] = [
        {
          id_lattes: null,
          nome: 'Novo Docente Sem Lattes',
        },
      ]

      const resultado = await gravarDocentes(docenteNovoSemId, mock.client)

      expect(resultado.contagem.inseridos).toBe(1)
      expect(resultado.contagem.atualizados).toBe(0)
      expect(mock.insertCalls.docentes).toHaveLength(1)
    })

    it('cenário Zélia: docente existente sem id_lattes + XML com id_lattes e nome que casa normalizado -> UPDATE com preenchimento de id_lattes, NUNCA INSERT', async () => {
      const mock = createMockSupabaseClient({
        docentes: [
          {
            id: 3,
            nome: 'Zélia Soares Macedo',
            id_lattes: null,
            scopus_id: '6602984180',
            indice_h: 18,
            bolsa_cnpq: 'PQ-2',
          },
        ],
      })

      const docenteImportadoLattes: DocenteParaGravar[] = [
        {
          id_lattes: '4820658428841295',
          nome: 'Zelia Soares Macedo',
        },
      ]

      const resultado = await gravarDocentes(docenteImportadoLattes, mock.client)

      expect(resultado.contagem.inseridos).toBe(0)
      expect(resultado.contagem.atualizados).toBe(1)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(resultado.erros).toHaveLength(0)

      expect(mock.insertCalls.docentes).toHaveLength(0)
      expect(mock.updateCalls.docentes).toHaveLength(1)

      const alvo = mock.database.docentes.find((d) => d.id === 3)
      expect(alvo).toBeDefined()
      expect(alvo?.id_lattes).toBe('4820658428841295')
      expect(alvo?.nome).toBe('Zelia Soares Macedo')
      // Preserva dados preexistentes se não sobrescritos
      expect(alvo?.scopus_id).toBe('6602984180')
      expect(alvo?.indice_h).toBe(18)
      expect(alvo?.bolsa_cnpq).toBe('PQ-2')
    })

    it('cenário id_lattes novo e nome que NÃO casa normalizado -> preserva comportamento de INSERT', async () => {
      const mock = createMockSupabaseClient({
        docentes: [
          {
            id: 3,
            nome: 'Zélia Soares Macedo',
            id_lattes: null,
          },
        ],
      })

      const docenteInedito: DocenteParaGravar[] = [
        {
          id_lattes: '9999888877776666',
          nome: 'Outro Professor Diferente',
        },
      ]

      const resultado = await gravarDocentes(docenteInedito, mock.client)

      expect(resultado.contagem.inseridos).toBe(1)
      expect(resultado.contagem.atualizados).toBe(0)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(mock.insertCalls.docentes).toHaveLength(1)
      expect(mock.updateCalls.docentes).toHaveLength(0)
      expect(mock.database.docentes).toHaveLength(2)
      expect(mock.database.docentes.some((d) => d.id_lattes === '9999888877776666')).toBe(true)
    })
  })

  describe('Etapa B - Recondução (orientacoes status/data_defesa/flag e publicacoes JCR e docentes categoria)', () => {
    it('preserva fator_impacto_jcr existente ao reimportar publicação sem JCR no XML', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [
          {
            id: 10,
            titulo: 'Síntese de Óxido de Grafeno',
            ano: 2025,
            autores: 'Silva, A.',
            periodico: 'Carbon',
            fator_impacto_jcr: 4.521,
          },
        ],
      })

      // Reimportação do Lattes que não traz fator_impacto_jcr
      const pubReimportada: PublicacaoParaGravar[] = [
        {
          titulo: 'Síntese de Óxido de Grafeno',
          ano: 2025,
          autores: 'Silva, A.; Barreto, L.',
          periodico: 'Carbon Journal',
          // fator_impacto_jcr ausente ou nulo
        },
      ]

      const resultado = await gravarPublicacoes(pubReimportada, mock.client)
      expect(resultado.contagem.atualizados).toBe(1)
      const pubNoBanco = mock.database.publicacoes.find((p) => p.id === 10)
      expect(pubNoBanco?.fator_impacto_jcr).toBe(4.521)
    })

    it('preserva estrato_qualis, tipo_producao, indicacao_nivel e justificativa_indicacao ao reimportar XML', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [
          {
            id: 15,
            titulo: 'Estudo Avançado de Materiais Cerâmicos',
            ano: 2025,
            autores: 'Barreto, L. S.',
            periodico: 'Ceramics International',
            estrato_qualis: 'A1',
            tipo_producao: 'Artigo em periódico',
            indicacao_nivel: 2,
            justificativa_indicacao: 'Publicação com elevado impacto e coautoria com discente.',
          },
        ],
      })

      // Reimportação do Lattes sem esses campos manuais
      const pubReimportada: PublicacaoParaGravar[] = [
        {
          titulo: 'Estudo Avançado de Materiais Cerâmicos',
          ano: 2025,
          autores: 'Barreto, L. S.; Silva, M.',
          periodico: 'Ceramics International (revisado)',
        },
      ]

      const resultado = await gravarPublicacoes(pubReimportada, mock.client)
      expect(resultado.contagem.atualizados).toBe(1)
      const pubNoBanco = mock.database.publicacoes.find((p) => p.id === 15)
      expect(pubNoBanco?.estrato_qualis).toBe('A1')
      expect(pubNoBanco?.tipo_producao).toBe('Artigo em periódico')
      expect(pubNoBanco?.indicacao_nivel).toBe(2)
      expect(pubNoBanco?.justificativa_indicacao).toBe(
        'Publicação com elevado impacto e coautoria com discente.',
      )
    })

    it('grava fator_impacto_jcr informado na importação de publicação', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [],
      })

      const novaPub: PublicacaoParaGravar[] = [
        {
          titulo: 'Artigo com JCR Alto',
          ano: 2025,
          autores: 'Docente A',
          periodico: 'Nature Materials',
          fator_impacto_jcr: 12.345,
        },
      ]

      const resultado = await gravarPublicacoes(novaPub, mock.client)
      expect(resultado.contagem.inseridos).toBe(1)
      const pubNoBanco = mock.database.publicacoes[0]
      expect(pubNoBanco.fator_impacto_jcr).toBe(12.345)
    })

    it('grava orientações com status concluido, data_defesa e flag_orientador_principal', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 1, nome: 'Prof Orientador', id_lattes: '1234567890123456' }],
        discentes: [{ id: 10, nome: 'Aluno Concluinte' }],
        orientacoes: [],
      })

      const listaOri: OrientacaoParaGravar[] = [
        {
          docente_identificador: '1234567890123456',
          discente_nome: 'Aluno Concluinte',
          tipo: 'Mestrado',
          inicio: '2023',
          fim: '2025',
          status: 'concluido',
          data_defesa: '2025-03-15',
          flag_orientador_principal: true,
        },
      ]

      const res = await gravarOrientacoes(listaOri, mock.client)
      expect(res.contagem.inseridos).toBe(1)
      const oriGravada = mock.database.orientacoes[0]
      expect(oriGravada.status).toBe('concluido')
      expect(oriGravada.data_defesa).toBe('2025-03-15')
      expect(oriGravada.flag_orientador_principal).toBe(true)
    })

    it('reimportação de orientações é idempotente e preserva integridade sem duplicar', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 1, nome: 'Prof Orientador', id_lattes: '1234567890123456' }],
        discentes: [{ id: 10, nome: 'Aluno Concluinte' }],
        orientacoes: [
          {
            id: 50,
            docente_id: 1,
            discente_id: 10,
            tipo: 'Mestrado',
            inicio: '2023',
            fim: '2025',
            status: 'concluido',
            data_defesa: '2025-03-15',
            flag_orientador_principal: true,
          },
        ],
      })

      const reimportacao: OrientacaoParaGravar[] = [
        {
          docente_identificador: '1234567890123456',
          discente_nome: 'Aluno Concluinte',
          tipo: 'Mestrado',
          inicio: '2023',
          fim: '2025',
          status: 'concluido',
          data_defesa: '2025-03-15',
          flag_orientador_principal: true,
        },
      ]

      const res = await gravarOrientacoes(reimportacao, mock.client)
      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(0)
      expect(mock.database.orientacoes).toHaveLength(1)
    })
  })

  describe('Gravação de publicações', () => {
    it('cenário 5: publicação nova -> realiza INSERT', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [
          {
            id: 1,
            titulo: 'Outro Artigo Já Existente',
            ano: 2022,
          },
        ],
      })

      const novaPub: PublicacaoParaGravar[] = [
        {
          titulo: 'Development of Magnetic Nanoparticles for Drug Delivery',
          autores: 'Silva, M.; Barreto, L. S.',
          periodico: 'Ceramics International',
          ano: 2024,
          doi: '10.1016/j.ceramint.2024.01.001',
        },
      ]

      const resultado = await gravarPublicacoes(novaPub, mock.client)

      expect(resultado.contagem.inseridos).toBe(1)
      expect(resultado.contagem.atualizados).toBe(0)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(mock.insertCalls.publicacoes).toHaveLength(1)
      expect(mock.updateCalls.publicacoes).toHaveLength(0)

      const inserida = mock.database.publicacoes.find((p) => p.ano === 2024)
      expect(inserida?.titulo).toBe('Development of Magnetic Nanoparticles for Drug Delivery')
    })

    it('cenário 6: publicação duplicada por título normalizado + ano -> realiza UPDATE e NÃO insert duplo', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [
          {
            id: 88,
            titulo: 'Development of Magnetic Nanoparticles for Drug Delivery', // versão original
            ano: 2024,
            autores: 'Silva, M.',
            periodico: 'Versão antiga da revista',
          },
        ],
      })

      // Mesma publicação com variações de acentuação/pontuação/espaços no título e mesmo ano
      const pubDuplicada: PublicacaoParaGravar[] = [
        {
          titulo: 'development of   magnetic  nanoparticles for drug delivery!',
          autores: 'Silva, M.; Barreto, L. S.',
          periodico: 'Ceramics International (Atualizada)',
          ano: 2024,
          doi: '10.1016/j.ceramint.2024.01.001',
        },
      ]

      const resultado = await gravarPublicacoes(pubDuplicada, mock.client)

      expect(resultado.contagem.inseridos).toBe(0)
      expect(resultado.contagem.atualizados).toBe(1)
      expect(resultado.contagem.ignorados).toBe(0)
      expect(mock.insertCalls.publicacoes).toHaveLength(0) // NENHUM insert duplo
      expect(mock.updateCalls.publicacoes).toHaveLength(1) // Houve UPDATE

      const atualizada = mock.database.publicacoes.find((p) => p.id === 88)
      expect(atualizada?.periodico).toBe('Ceramics International (Atualizada)')
      expect(atualizada?.autores).toBe('Silva, M.; Barreto, L. S.')
    })

    it('cenário 7: mesmo título com anos diferentes -> são registros distintos (INSERT)', async () => {
      const mock = createMockSupabaseClient({
        publicacoes: [
          {
            id: 50,
            titulo: 'Estudo Comparativo de Materiais',
            ano: 2022,
          },
        ],
      })

      const pubAnoDiferente: PublicacaoParaGravar[] = [
        {
          titulo: 'Estudo Comparativo de Materiais',
          autores: 'Autor Teste',
          periodico: 'Revista Teste',
          ano: 2024,
        },
      ]

      const resultado = await gravarPublicacoes(pubAnoDiferente, mock.client)

      expect(resultado.contagem.inseridos).toBe(1)
      expect(resultado.contagem.atualizados).toBe(0)
      expect(mock.insertCalls.publicacoes).toHaveLength(1)
    })
  })

  describe('Gravação das 7 tabelas adicionais (Subetapa 2C)', () => {
    it('cenário 8: orientações -> resolve docente e discente (cria discente se inexistente) e faz dedupe', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 1, nome: 'Prof Orientador', id_lattes: '1234567890123456' }],
        discentes: [{ id: 10, nome: 'Aluno Ja Existente' }],
        orientacoes: [
          {
            id: 100,
            docente_id: 1,
            discente_id: 10,
            tipo: 'Mestrado',
            inicio: '2023',
            status: 'ativo',
          },
        ],
      })

      const listaOri: OrientacaoParaGravar[] = [
        // 1. Orientação existente -> deve dar UPDATE
        {
          docente_identificador: '1234567890123456',
          discente_nome: 'Aluno Ja Existente',
          tipo: 'Mestrado',
          inicio: '2023',
          fim: '2025',
          status: 'concluido',
        },
        // 2. Nova orientação com novo aluno -> deve criar discente e INSERT na orientação
        {
          docente_identificador: '1234567890123456',
          discente_nome: 'Aluno Novo Inedito',
          tipo: 'Doutorado',
          inicio: '2024',
          status: 'ativo',
        },
      ]

      const res = await gravarOrientacoes(listaOri, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
      expect(res.contagem.ignorados).toBe(0)

      // Verifica criação do aluno novo
      expect(mock.database.discentes.some((d) => d.nome === 'Aluno Novo Inedito')).toBe(true)
    })

    it('cenário 10: projetos de pesquisa -> vincula coordenador e dedupe por título + início', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 5, nome: 'Coordenador Teste', id_lattes: '9999999999999999' }],
        projetos_pesquisa: [
          {
            id: 20,
            titulo: 'Projeto Antigo',
            inicio: '2022',
          },
        ],
      })

      const listaProjetos: ProjetoPesquisaParaGravar[] = [
        // Update
        {
          titulo: 'Projeto Antigo',
          inicio: '2022',
          fim: '2024',
          financiamento: true,
          orgao_fomento: 'FAPESP',
          coordenador_identificador: '9999999999999999',
        },
        // Insert
        {
          titulo: 'Projeto Novo 2023',
          inicio: '2023',
          financiamento: false,
          coordenador_identificador: 'Coordenador Teste',
        },
      ]

      const res = await gravarProjetosPesquisa(listaProjetos, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
      const projetoAtualizado = mock.database.projetos_pesquisa.find((p) => p.id === 20)
      expect(projetoAtualizado?.coordenador_id).toBe(5)
      expect(projetoAtualizado?.orgao_fomento).toBe('FAPESP')
    })

    it('cenário 11: premiações -> dedupe por título + ano', async () => {
      const mock = createMockSupabaseClient({
        premiacoes: [{ id: 1, titulo: 'Prêmio Melhor Artigo', ano: 2023, instituicao: 'SBC' }],
      })

      const lista: PremiacaoParaGravar[] = [
        // Update
        {
          titulo: 'prêmio melhor artigo',
          ano: 2023,
          instituicao: 'SBC Atualizada',
          nome_premiado: 'Prof',
        },
        // Insert
        { titulo: 'Medalha de Honra', ano: 2024, instituicao: 'MEC', nome_premiado: 'Prof' },
      ]

      const res = await gravarPremiacoes(lista, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
    })

    it('cenário 12: produção técnica -> tipo Software/Patente/Relatório e dedupe por título+ano', async () => {
      const mock = createMockSupabaseClient({
        producao_tecnica: [{ id: 1, titulo: 'Sistema Web PPG', ano: 2023, tipo: 'Software' }],
      })

      const lista: ProducaoTecnicaParaGravar[] = [
        { titulo: 'sistema web ppg', ano: 2023, tipo: 'Software', autores: 'Silva' },
        { titulo: 'Relatório Técnico Final', ano: 2024, tipo: 'Relatório', autores: 'Silva' },
      ]

      const res = await gravarProducaoTecnica(lista, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
    })

    it('cenário 13: patentes -> dedupe por INPI ou título, status estrito', async () => {
      const mock = createMockSupabaseClient({
        patentes: [
          { id: 1, titulo: 'Nanopartículas', inpi: 'BR 10 2022 0001', status: 'Pendente' },
        ],
      })

      const lista: PatenteParaGravar[] = [
        // Mesma patente com mesmo INPI -> update
        {
          titulo: 'Nanopartículas Magnéticas',
          inpi: 'br 10 2022 0001',
          status: 'Concessão',
          autores: 'Barreto',
        },
        // Nova patente -> insert
        {
          titulo: 'Nova Tecnologia 2024',
          inpi: 'BR 10 2024 0002',
          status: 'Pendente',
          autores: 'Barreto',
        },
      ]

      const res = await gravarPatentes(lista, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
    })

    it('cenário 14: eventos -> dedupe por docente + evento + local_data', async () => {
      const mock = createMockSupabaseClient({
        eventos: [
          {
            id: 1,
            docente: 'Prof Ledjane',
            evento: 'Encontro de Materiais',
            local_data: 'Aracaju - 2023',
            papel: 'Participante',
          },
        ],
      })

      const lista: EventoParaGravar[] = [
        // Update
        {
          docente: 'Prof Ledjane',
          evento: 'encontro de materiais',
          local_data: 'Aracaju - 2023',
          papel: 'Palestrante',
        },
        // Insert
        {
          docente: 'Prof Ledjane',
          evento: 'Congresso Internacional',
          local_data: 'Paris - 2024',
          papel: 'Apresentador de Trabalho',
        },
      ]

      const res = await gravarEventos(lista, mock.client)

      expect(res.contagem.atualizados).toBe(1)
      expect(res.contagem.inseridos).toBe(1)
    })
  })

  describe('gravarDadosLattes (coordenação geral 8 tabelas)', () => {
    it('executa em lote todas as 8 tabelas e retorna relatório consolidado', async () => {
      const mock = createMockSupabaseClient({
        docentes: [{ id: 1, nome: 'Docente Cadastrado', id_lattes: '1111111111111111' }],
        publicacoes: [{ id: 10, titulo: 'Artigo Existente', ano: 2023 }],
      })

      const relatorio = await gravarDadosLattes(
        {
          docentes: [
            // Existente -> update
            { id_lattes: '1111111111111111', nome: 'Docente Cadastrado Atualizado' },
            // Novo -> insert
            { id_lattes: '2222222222222222', nome: 'Novo Docente' },
          ],
          publicacoes: [
            // Existente -> update
            { titulo: 'artigo existente', ano: 2023, autores: 'Autor', periodico: 'Rev' },
            // Nova -> insert
            {
              titulo: 'Nova Publicacao Inedita',
              ano: 2024,
              autores: 'Autor 2',
              periodico: 'Rev 2',
            },
          ],
          orientacoes: [
            {
              discente_nome: 'Aluno Teste',
              tipo: 'Mestrado',
              inicio: '2023',
              status: 'ativo',
            },
          ],
          projetos_pesquisa: [
            {
              titulo: 'Projeto Teste',
              inicio: '2023',
              financiamento: false,
            },
          ],
          premiacoes: [
            {
              titulo: 'Prêmio Teste',
              ano: 2023,
              instituicao: 'Inst',
              nome_premiado: 'Docente',
            },
          ],
          producao_tecnica: [
            {
              titulo: 'Software Teste',
              ano: 2023,
              tipo: 'Software',
              autores: 'Docente',
            },
          ],
          patentes: [
            {
              titulo: 'Patente Teste',
              status: 'Pendente',
              autores: 'Docente',
              inpi: 'BR123',
            },
          ],
          eventos: [
            {
              docente: 'Docente Teste',
              evento: 'Evento Teste',
              local_data: '2023',
              papel: 'Participante',
            },
          ],
        },
        mock.client,
      )

      expect(relatorio.docentes).toEqual({
        inseridos: 1,
        atualizados: 1,
        ignorados: 0,
      })

      expect(relatorio.publicacoes).toEqual({
        inseridos: 1,
        atualizados: 1,
        ignorados: 0,
      })

      expect(relatorio.orientacoes.inseridos).toBe(1)
      expect(relatorio.projetos_pesquisa.inseridos).toBe(1)
      expect(relatorio.premiacoes.inseridos).toBe(1)
      expect(relatorio.producao_tecnica.inseridos).toBe(1)
      expect(relatorio.patentes.inseridos).toBe(1)
      expect(relatorio.eventos.inseridos).toBe(1)

      expect(relatorio.erros).toHaveLength(0)
    })

    it('desativação de disciplinas: não grava disciplinas nem vínculos nas tabelas do banco', async () => {
      const mock = createMockSupabaseClient()

      // Tenta gravar disciplinas diretamente via gravarDisciplinas
      const resDisc = await gravarDisciplinas(
        [
          {
            nome: 'Termodinâmica de Materiais',
            codigo: 'MAT001',
            ano: 2025,
            docente_id: 1,
          },
          {
            nome: 'Cinética e Transformações de Fases',
            codigo: 'MAT002',
            ano: 2025,
            docente_id: 2,
          },
        ],
        mock.client,
      )

      expect(resDisc.contagem).toEqual({
        inseridos: 0,
        atualizados: 0,
        ignorados: 2,
      })
      expect(resDisc.erros).toHaveLength(0)
      // Nenhuma chamada a 'disciplinas' ou 'disciplinas_docentes' no Supabase
      expect(mock.insertCalls.disciplinas || []).toHaveLength(0)
      expect(mock.updateCalls.disciplinas || []).toHaveLength(0)

      // Tenta gravar através do pipeline completo gravarDadosLattes
      const relatorio = await gravarDadosLattes(
        {
          disciplinas: [
            {
              nome: 'Caracterização de Materiais',
              codigo: 'MAT003',
              ano: 2026,
            },
          ],
        },
        mock.client,
      )

      expect(relatorio.disciplinas).toEqual({
        inseridos: 0,
        atualizados: 0,
        ignorados: 1,
      })
      expect(relatorio.erros).toHaveLength(0)
    })
  })
})

describe('D-55 — orientação de pós-doutorado grava pesquisador, não discente', () => {
  const posDoc: OrientacaoParaGravar = {
    docente_id: 1,
    discente_nome: 'Pesquisadora Ficticia',
    tipo: 'Pós-Doutorado',
    inicio: '2025-02',
    fim: '',
    status: 'em_andamento',
    flag_orientador_principal: false,
  }
  const docentes = [{ id: 1, nome: 'Docente Um', id_lattes: null }]

  it('cria o pesquisador e liga a orientação a ele (sem discente)', async () => {
    const { client, database, insertCalls } = createMockSupabaseClient({ docentes })
    const res = await gravarOrientacoes([posDoc], client)
    expect(res.erros).toEqual([])
    expect(insertCalls.discentes).toHaveLength(0)
    expect(insertCalls.pesquisadores).toHaveLength(1)
    expect(insertCalls.pesquisadores[0]).toMatchObject({
      nome: 'Pesquisadora Ficticia',
      status: 'em_andamento',
      docente_supervisor_id: 1,
    })
    const ori = database.orientacoes[0]
    expect(ori.discente_id).toBeNull()
    expect(ori.pesquisador_id).toBe(database.pesquisadores[0].id)
    // O supervisor é o responsável: a flag fica verdadeira mesmo vindo falsa do Lattes
    expect(ori.flag_orientador_principal).toBe(true)
  })

  it('reaproveita o pesquisador já cadastrado e não duplica a orientação ao reimportar', async () => {
    const { client, database, insertCalls } = createMockSupabaseClient({
      docentes,
      pesquisadores: [{ id: 9, nome: 'Pesquisadora Ficticia' }],
    })
    await gravarOrientacoes([posDoc], client)
    await gravarOrientacoes([posDoc], client)
    expect(insertCalls.pesquisadores).toHaveLength(0)
    expect(database.orientacoes).toHaveLength(1)
    expect(database.orientacoes[0].pesquisador_id).toBe(9)
  })

  it('concluída: o pesquisador nasce concluído, nunca vira egresso', async () => {
    const { client, insertCalls } = createMockSupabaseClient({ docentes })
    await gravarOrientacoes(
      [{ ...posDoc, status: 'concluido', inicio: '2023-02', fim: '2024-02' }],
      client,
    )
    expect(insertCalls.pesquisadores[0].status).toBe('concluido')
    expect(insertCalls.discentes).toHaveLength(0)
  })

  it('Mestrado segue criando discente e sem pesquisador_id', async () => {
    const { client, database, insertCalls } = createMockSupabaseClient({ docentes })
    await gravarOrientacoes(
      [
        {
          ...posDoc,
          tipo: 'Mestrado',
          discente_nome: 'Aluna Ficticia',
          flag_orientador_principal: true,
        },
      ],
      client,
    )
    expect(insertCalls.pesquisadores).toHaveLength(0)
    expect(insertCalls.discentes).toHaveLength(1)
    expect(database.orientacoes[0].pesquisador_id ?? null).toBeNull()
  })
})

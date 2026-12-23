export type Role = 'suporte' | 'coordenador' | 'auxiliar' | 'docente' | 'capes'
export type LegacyRole = 'admin' | 'editor' | 'viewer'
export type AnyRole = Role | LegacyRole

export type Profile = {
  id: number
  user_id: string
  email: string
  name: string
  role: Role
  docente_id?: number | null
  /** Rótulo de coordenação (H-32): o adjunto tem o papel coordenador. */
  cargo?: 'coordenador_adjunto' | null
  /** Docente avaliador (D-54): vista ampla somente leitura; só vale para o papel docente. */
  avaliador?: boolean
  /** Senha provisória gerada pela coordenação (D-48): preenchida = troca obrigatória. */
  senha_provisoria_em?: string | null
}

export type Docente = {
  id: number
  nome: string
  scopus_id: string
  indice_h: number
  bolsa_cnpq: string
  jdp: boolean
  licenca: string
  status?: boolean
  id_lattes?: string | null
  openalex_id?: string | null
  categoria?: 'permanente' | 'colaborador' | 'visitante' | 'jdp' | null
  cpf?: string
  siape?: string
  email?: string
  orc_id?: string | null
  jdp_desde?: number | null
  ano_doutorado?: number | null
  /** Nº de programas em que é docente permanente, incluindo o PPG-DCEM (mínimo 1) */
  programas_permanente?: number | null
  /** Mês e ano de ingresso na UFS (AAAA-MM): tempo de serviço, último critério de desempate. */
  ingresso_ufs?: string
}

export type EstratoQualis = 'A1' | 'A2' | 'A3' | 'A4' | 'B1' | 'B2' | 'B3' | 'B4' | 'C'

export type Qualis = {
  id: number
  estrato: string
  nome: string
  descricao?: string | null
  created_at?: string
}
export type QualisOrigem = 'manual' | 'sugerido_confirmado'
export type TipoProducao = 'Artigo em periódico' | 'Trabalho em anais' | 'Capítulo'
export type IndicacaoNivel = 2 | 3

export type Publicacao = {
  id: number
  titulo: string
  autores: string
  periodico: string
  ano: number
  doi: string
  justificativa: string
  link_comprovacao: string
  observacoes: string
  fator_impacto_jcr?: number | null
  estrato_qualis?: EstratoQualis | null
  tipo_producao?: TipoProducao | null
  indicacao_nivel?: IndicacaoNivel | null
  justificativa_indicacao?: string | null
  qualis_origem?: QualisOrigem | null
  qualis_sugestao_justificativa?: string | null
  fator_impacto_tipo?: 'JCR' | 'FWCI' | 'OUTRO' | null
  fator_impacto_valor?: number | null
  fator_impacto_outro?: string
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
  /** §7º da IN: docente a quem a publicação é atribuída no PDQ quando há mais de um autor docente. */
  docente_atribuido_id?: number | null
}

export type Mobilidade = {
  id: number
  tipo: 'docente' | 'discente' | 'visitante'
  nome: string
  instituicao: string
  periodo: string
  link: string
  modalidade: 'nacional' | 'internacional' | 'regional'
  link_comprovacao: string
  observacoes: string
}

export type EventoTipo = 'Trabalho completo' | 'Resumo'
export type EventoNacionalidade = 'Nacional' | 'Internacional'

export type Evento = {
  id: number
  docente: string
  evento: string
  local_data: string
  papel: string
  link_comprovacao: string
  observacoes: string
  tipo?: EventoTipo | null
  nacionalidade?: EventoNacionalidade | null
  financiadores?: string
  valor_total?: number | null
  comprovante_url?: string | null
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
}

export type PatenteTipoInpi =
  | 'Patente de Invenção (PI)'
  | 'Modelo de Utilidade (MU)'
  | 'Certificado de Adição'
  | 'Desenho Industrial'
  | 'Programa de Computador'
  | 'Topografia de Circuitos'
  | 'Marca'

export type Patente = {
  id: number
  titulo: string
  status: 'Concessão' | 'Licenciamento' | 'Pendente' | string
  autores: string
  inpi: string
  link_comprovacao: string
  observacoes: string
  created_at?: string
  ambito?: 'nacional' | 'internacional' | string | null
  tipo?: PatenteTipoInpi | string | null
  /** Ano de depósito (ou concessão) usado nos indicadores CAPES. */
  ano_deposito?: number | null
  /** Patente com autoria de discente ou egresso (DPPDE, item 2.2.3) */
  com_discente_egresso?: boolean | null
  discentes_egressos?: string | null
  comprovante_url?: string | null
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
}

export type Discente = {
  id: number
  nome: string
  /** Vem da tabela de dados pessoais (D-49); vazio para quem não pode lê-lo. */
  cpf: string
  /** Indicador aberto de que há CPF cadastrado (mantido por gatilho no banco). */
  cpf_informado?: boolean
  data_ingresso: string
  status: 'em_andamento' | 'titulado' | 'desligado'
  data_conclusao?: string | null
  link_lattes: string
  link_comprovacao: string
  observacoes: string
  orientador?: string
  ano_conclusao?: string
  tipo_curso?: string
  projeto_id?: number | null
  docente_orientador_id?: number | null
}

/** Pós-doutorando supervisionado por docente do programa (D-55). Não é discente. */
export type Pesquisador = {
  id: number
  nome: string
  data_ingresso: string
  /** Conclusão em AAAA-MM (mesmo nome de Discentes, D-29). */
  ano_conclusao: string
  status: 'em_andamento' | 'concluido' | 'desligado'
  docente_supervisor_id?: number | null
  /** Nome do supervisor, preenchido ao escolher o docente (mesmo formato do orientador). */
  supervisor: string
  link_lattes: string | null
  link_comprovacao: string | null
  observacoes: string | null
  created_at?: string
}

export type EgressoAtuacaoSetor =
  | 'ensino_superior'
  | 'instituicao_pesquisa'
  | 'industria_servicos'
  | 'outro'
  | 'nao_atua_na_area'

export type Egresso = {
  id: number
  nome: string
  ano_titulacao: number | null
  atuacao_profissional: string
  link_lattes: string
  link_comprovacao: string
  observacoes: string
  ano_ingresso?: string | null
  tipo_curso?: string | null
  docente_orientador_id?: number | null
  orientador?: string | null
  lattes_id?: string | null
  nacionalidade?: string | null
  /** Atuação atual (itens 2.3.1 a 2.3.3): '' = não informado */
  atuacao_setor?: EgressoAtuacaoSetor | '' | null
  atuacao_pais?: 'brasil' | 'exterior' | '' | null
  /** Destaque do programa por faixa de titulação (item 2.3.4) */
  destaque?: boolean | null
  destaque_justificativa?: string | null
}

export type Orientacao = {
  id: number
  docente_id: number | null
  discente_id: number | null
  /** Pós-doutorado (D-55): a orientação liga a um pesquisador, não a um discente. */
  pesquisador_id?: number | null
  tipo: string
  inicio: string
  fim: string
  status: 'ativo' | 'concluido' | 'cancelado' | 'em_andamento'
  cancelado?: boolean
  status_efetivo?: 'em_andamento' | 'concluido' | 'cancelado'
  link_comprovacao: string
  observacoes: string
  data_defesa?: string | null
  flag_orientador_principal?: boolean
  titulo_trabalho?: string
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
}

export type ProjetoPesquisaClassificacao = 'institucional' | 'individual'

export type ProjetoPesquisa = {
  id: number
  titulo: string
  descricao: string
  inicio: string
  fim: string
  coordenador_id: number | null
  financiamento: boolean
  orgao_fomento: string
  financiador_nome?: string | null
  valor_financiamento?: number | null
  comprovante_url?: string | null
  link_comprovacao: string
  observacoes: string
  classificacao?: ProjetoPesquisaClassificacao | null
  linha_pesquisa_id?: number | null
}

export type ProjetoDiscente = {
  projeto_id: number
  discente_id: number
  papel?: string | null
  created_at?: string
}

export type NivelDisciplina = 'graduacao' | 'pos_graduacao'

export type DisciplinaDocente = {
  id: number
  disciplina_id: number
  docente_id: number
  created_at?: string
}

export type Disciplina = {
  id: number
  nome: string
  codigo: string
  creditos: number
  ano_semestre: string
  link_comprovacao: string
  observacoes: string
  docente_id?: number | null
  nivel?: NivelDisciplina | null
  docentes_ids?: number[]
  ementa?: string
  referencias?: string
}

export type TipoIniciacaoCientifica =
  | 'iniciacao_cientifica'
  | 'iniciacao_tecnologica'
  | 'iniciacao_extensao'

export type IniciacaoCientifica = {
  id: number
  discente_id?: number | null
  discente_nome?: string | null
  tipo: TipoIniciacaoCientifica
  ano?: number | null
  docente_orientador_id?: number | null
  projeto_id?: number | null
  titulo: string
  observacoes?: string | null
  bolsa_cnpq?: string | null
  /** Orientação espelhada (sincronizada pelo banco, D-30). */
  orientacao_id?: number | null
  created_at?: string
  updated_at?: string
  linha_pesquisa_id?: number | null
  inicio?: string
  fim?: string
}

export type ProjetoParticipante = {
  projeto_id: number
  docente_id: number
  papel?: string | null
  created_at?: string
}

export type ProducaoTecnica = {
  id: number
  titulo: string
  ano: number | null
  autores: string
  tipo: 'Software' | 'Patente' | 'Relatório'
  link_comprovacao: string
  observacoes: string
  comprovante_url?: string | null
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
}

export type ImpactoSocial = {
  id: number
  titulo: string
  descricao: string
  ano: number | null
  link_comprovacao: string
  observacoes: string
  item_ficha?: string | null
  abrangencia?: string | null
  comprovante_url?: string | null
  projeto_id?: number | null
  linha_pesquisa_id?: number | null
}

export type ImpactoVinculoEntidade =
  | 'producao_tecnica'
  | 'patentes'
  | 'premiacoes'
  | 'projetos_pesquisa'
  | 'publicacoes'
  | string

export type ImpactoVinculo = {
  id: number
  impacto_social_id: number
  entidade: ImpactoVinculoEntidade
  entidade_id: number
  created_at?: string
}

export type Premissao = {
  id: number
  titulo: string
  ano: number | null
  nome_premiado: string
  instituicao: string
  link_comprovacao: string
  observacoes: string
}

export type Premicao = {
  id: number
  titulo: string
  ano: number | null
  nome_premiado: string
  instituicao: string
  link_comprovacao: string
  observacoes: string
  abrangencia?: string | null
  tipo_premio?: string | null
  comprovante_url?: string | null
  projeto_id?: number | null
}

export type Premiacao = Premicao

export type LinhaPesquisa = {
  id: number
  nome: string
  area?: string | null
  descricao?: string
  created_at?: string
}

export type DocenteLinha = {
  id: number
  docente_id: number
  linha_id: number
  created_at?: string
}

export type ProjetoLinha = {
  id: number
  projeto_id: number
  linha_id: number
  created_at?: string
}

export type PublicacaoDocente = {
  id: number
  publicacao_id: number
  docente_id: number
  created_at?: string
}

export type PublicacaoCoautorProgramaTipo = 'orientando' | 'egresso' | 'pesquisador' | 'sem_coautoria'

export type PublicacaoCoautorPrograma = {
  id: number
  publicacao_id: number
  discente_id?: number | null
  egresso_id?: number | null
  pesquisador_id?: number | null
  tipo: PublicacaoCoautorProgramaTipo
  nome_citado: string
  grau_confianca?: number | null
  confirmado_por?: string | null
  confirmado_em: string
  created_at: string
}

export type LogAcao = 'criar' | 'editar' | 'excluir' | string

export type LogRegistro = {
  id: number
  user_id?: string | null
  user_email?: string | null
  user_nome?: string | null
  acao: LogAcao
  entidade: string
  entidade_id?: string | null
  detalhes?: Record<string, any> | null
  created_at?: string
}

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
import { exibirMesAno, mesAnoAtingido, parseMesAno } from '@/lib/datas/mes-ano'
import { normalizarCurso } from '@/lib/filtros/segmentos'
import { ehTipoPosDoutorado } from '@/lib/orientacoes/tipos'
import type {
  RegraLacuna,
  ResumoRegraLacuna,
  DetalheRegraLacuna,
  RelatorioLacunasResposta,
} from './types'

export function textoVazio(val: unknown): boolean {
  if (val === null || val === undefined) return true
  if (typeof val === 'string') return val.trim().length === 0
  return false
}

function anoInvalido(val: unknown): boolean {
  if (val === null || val === undefined) return true
  const num = Number(val)
  return isNaN(num) || num <= 0
}

export const REGRAS_DOCENTES: RegraLacuna<Docente>[] = [
  {
    id: 'docente_sem_scopus_id',
    tabela: 'docentes',
    campos: ['scopus_id'],
    descricao: 'Docente sem Scopus ID',
    severidade: 'critica',
    grupo: 'Identificadores e Métricas',
    avaliar: (docente) => {
      const tem = textoVazio(docente.scopus_id)
      return {
        temLacuna: tem,
        motivo: tem ? 'Scopus ID não informado' : undefined,
      }
    },
  },
  {
    id: 'docente_sem_openalex_id',
    tabela: 'docentes',
    campos: ['openalex_id'],
    descricao: 'Docente sem OpenAlex ID',
    severidade: 'atencao',
    grupo: 'Identificadores e Métricas',
    avaliar: (docente) => {
      const tem = textoVazio(docente.openalex_id)
      return {
        temLacuna: tem,
        motivo: tem ? 'OpenAlex ID não informado' : undefined,
      }
    },
  },
  {
    id: 'docente_sem_id_lattes',
    tabela: 'docentes',
    campos: ['id_lattes'],
    descricao: 'Docente sem ID Lattes',
    severidade: 'critica',
    grupo: 'Identificadores e Métricas',
    avaliar: (docente) => {
      const tem = textoVazio(docente.id_lattes)
      return {
        temLacuna: tem,
        motivo: tem ? 'ID Lattes (16 dígitos) não cadastrado' : undefined,
      }
    },
  },
  {
    id: 'docente_indice_h_ausente_ou_zero',
    tabela: 'docentes',
    campos: ['indice_h'],
    descricao: 'Docente com índice-h ausente ou zero',
    severidade: 'atencao',
    grupo: 'Identificadores e Métricas',
    avaliar: (docente) => {
      const h = docente.indice_h
      const tem = h === null || h === undefined || Number(h) <= 0 || isNaN(Number(h))
      return {
        temLacuna: tem,
        motivo: tem ? 'Índice-h não informado ou igual a 0' : undefined,
      }
    },
  },
  {
    id: 'docente_sem_bolsa_cnpq',
    tabela: 'docentes',
    campos: ['bolsa_cnpq'],
    descricao: 'Docente sem bolsa CNPq informada',
    severidade: 'atencao',
    grupo: 'Fomento e Bolsas',
    avaliar: (docente) => {
      const tem = textoVazio(docente.bolsa_cnpq)
      return {
        temLacuna: tem,
        motivo: tem ? 'Bolsa de produtividade CNPq não informada' : undefined,
      }
    },
  },
  {
    id: 'docente_permanente_sem_linha_pesquisa',
    tabela: 'docentes',
    campos: ['linhas_pesquisa'],
    descricao: 'Docente permanente sem linha de pesquisa',
    severidade: 'critica',
    grupo: 'Acadêmico',
    avaliar: (docente) => {
      const doc = docente as any
      const isPermanente =
        String(doc.categoria || '')
          .toLowerCase()
          .trim() === 'permanente'
      if (!isPermanente) return { temLacuna: false }
      const qtdLinhas = Array.isArray(doc.docentes_linhas)
        ? doc.docentes_linhas.length
        : typeof doc.total_linhas === 'number'
          ? doc.total_linhas
          : 0
      const tem = qtdLinhas === 0
      return {
        temLacuna: tem,
        motivo: tem
          ? 'Docente da categoria permanente sem nenhuma linha de pesquisa vinculada'
          : undefined,
      }
    },
  },
  {
    id: 'docente_sem_projeto_pesquisa',
    tabela: 'docentes',
    campos: ['projetos_participantes', 'coordenador_id'],
    descricao: 'Docente sem participação estruturada em projeto',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (docente) => {
      const doc = docente as any
      const qtdParticipacoes = Array.isArray(doc.projetos_participantes)
        ? doc.projetos_participantes.length
        : typeof doc.total_participacoes_projetos === 'number'
          ? doc.total_participacoes_projetos
          : 0
      const qtdCoordenacoes = Array.isArray(doc.projetos_coordenados)
        ? doc.projetos_coordenados.length
        : typeof doc.total_projetos_coordenados === 'number'
          ? doc.total_projetos_coordenados
          : 0
      const tem = qtdParticipacoes === 0 && qtdCoordenacoes === 0
      return {
        temLacuna: tem,
        motivo: tem
          ? 'Docente sem nenhuma participação estruturada ou coordenação em projeto de pesquisa'
          : undefined,
      }
    },
  },
  {
    id: 'docente_jdp_expirado',
    tabela: 'docentes',
    campos: ['jdp', 'jdp_desde', 'ano_doutorado'],
    descricao:
      'Docente marcado como JDP com condição expirada (4 anos completos como JDP ou 10 anos completos de doutorado)',
    severidade: 'atencao',
    grupo: 'Identificação Cadastral',
    avaliar: (docente) => {
      if (!docente.jdp) return { temLacuna: false }
      const anoCorrente = new Date().getFullYear()
      const jdpDesde = docente.jdp_desde ? Number(docente.jdp_desde) : null
      const anoDoutorado = docente.ano_doutorado ? Number(docente.ano_doutorado) : null

      const expiradoJdp = jdpDesde !== null && !isNaN(jdpDesde) && jdpDesde + 4 <= anoCorrente
      const expiradoDoutorado =
        anoDoutorado !== null && !isNaN(anoDoutorado) && anoDoutorado + 10 <= anoCorrente

      const tem = expiradoJdp || expiradoDoutorado
      let motivo: string | undefined
      if (expiradoJdp && expiradoDoutorado) {
        motivo = `Condição JDP expirada: 4 anos completos como JDP (desde ${jdpDesde}) e 10 anos completos de doutorado (${anoDoutorado})`
      } else if (expiradoJdp) {
        motivo = `Condição JDP expirada: início em ${jdpDesde} (4 anos completos, limite máximo da CAPES)`
      } else if (expiradoDoutorado) {
        motivo = `Condição JDP expirada: doutorado obtido em ${anoDoutorado} (10 anos completos de doutorado)`
      }

      return {
        temLacuna: tem,
        motivo,
      }
    },
  },
  {
    id: 'docente_jdp_sem_categoria_permanente',
    tabela: 'docentes',
    campos: ['jdp', 'categoria'],
    descricao: 'Docente marcado como JDP sem categoria Permanente',
    severidade: 'critica',
    grupo: 'Identificação Cadastral',
    avaliar: (docente) => {
      if (!docente.jdp) return { temLacuna: false }
      const isPermanente =
        String(docente.categoria || '')
          .toLowerCase()
          .trim() === 'permanente'
      const tem = !isPermanente
      return {
        temLacuna: tem,
        motivo: tem
          ? `Docente marcado como JDP com categoria "${docente.categoria || 'Não informada'}". Apenas docentes Permanentes podem ser JDP.`
          : undefined,
      }
    },
  },
]

export const REGRAS_DISCENTES: RegraLacuna<Discente>[] = [
  {
    id: 'discente_sem_cpf',
    tabela: 'discentes',
    campos: ['cpf'],
    descricao: 'Discente sem CPF',
    severidade: 'critica',
    grupo: 'Identificação Cadastral',
    avaliar: (discente) => {
      // D-49: o número do CPF só é lido pela gestão e pelo orientador; o indicador aberto
      // `cpf_informado` mantém a lacuna certa para todos os perfis.
      const tem =
        discente.cpf_informado !== undefined ? !discente.cpf_informado : textoVazio(discente.cpf)
      return {
        temLacuna: tem,
        motivo: tem ? 'CPF não informado' : undefined,
      }
    },
  },
  {
    id: 'discente_sem_data_ingresso',
    tabela: 'discentes',
    campos: ['data_ingresso'],
    descricao: 'Discente sem ano de ingresso',
    severidade: 'atencao',
    grupo: 'Identificação Cadastral',
    avaliar: (discente) => {
      const tem = textoVazio(discente.data_ingresso)
      return {
        temLacuna: tem,
        motivo: tem ? 'Data ou ano de ingresso não informado' : undefined,
      }
    },
  },
  {
    id: 'discente_sem_link_lattes',
    tabela: 'discentes',
    campos: ['link_lattes'],
    descricao: 'Discente sem link Lattes',
    severidade: 'atencao',
    grupo: 'Identificação Cadastral',
    avaliar: (discente) => {
      const tem = textoVazio(discente.link_lattes)
      return {
        temLacuna: tem,
        motivo: tem ? 'Link do currículo Lattes não informado' : undefined,
      }
    },
  },
  {
    id: 'discente_sem_status',
    tabela: 'discentes',
    campos: ['status'],
    descricao: 'Discente sem status',
    severidade: 'critica',
    grupo: 'Situação Acadêmica',
    avaliar: (discente) => {
      const tem = textoVazio(discente.status)
      return {
        temLacuna: tem,
        motivo: tem ? 'Status acadêmico não definido' : undefined,
      }
    },
  },
  {
    id: 'discente_sem_docente_orientador',
    tabela: 'discentes',
    campos: ['docente_orientador_id'],
    descricao: 'Discente sem orientador vinculado',
    severidade: 'critica',
    grupo: 'Acadêmico',
    avaliar: (discente) => {
      const tem =
        discente.docente_orientador_id === null ||
        discente.docente_orientador_id === undefined ||
        Number(discente.docente_orientador_id) <= 0
      return {
        temLacuna: tem,
        motivo: tem ? 'Docente orientador estruturado não vinculado ao discente' : undefined,
      }
    },
  },
  {
    id: 'discente_sem_projeto_pesquisa',
    tabela: 'discentes',
    campos: ['projeto_id'],
    descricao: 'Discente sem projeto de pesquisa vinculado',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (discente) => {
      const d = discente as any
      const qtdProjetosPonte =
        typeof d.total_projetos_vinculados === 'number'
          ? d.total_projetos_vinculados
          : Array.isArray(d.projetos_discentes)
            ? d.projetos_discentes.length
            : 0

      const temProjetoLegado =
        discente.projeto_id !== null &&
        discente.projeto_id !== undefined &&
        Number(discente.projeto_id) > 0

      const temVinculo = qtdProjetosPonte > 0 || temProjetoLegado
      return {
        temLacuna: !temVinculo,
        motivo: !temVinculo
          ? 'Projeto de pesquisa estruturado não vinculado ao discente'
          : undefined,
      }
    },
  },
]

// 1. PUBLICAÇÕES
export const REGRAS_PUBLICACOES: RegraLacuna<Publicacao>[] = [
  {
    id: 'publicacao_sem_ano',
    tabela: 'publicacoes',
    campos: ['ano'],
    descricao: 'Publicação sem ano',
    severidade: 'critica',
    grupo: 'Produção',
    avaliar: (pub) => {
      const tem = anoInvalido(pub.ano)
      return {
        temLacuna: tem,
        motivo: tem ? 'Ano de publicação não informado ou inválido' : undefined,
      }
    },
  },
  {
    id: 'publicacao_sem_doi',
    tabela: 'publicacoes',
    campos: ['doi'],
    descricao: 'Publicação sem DOI',
    severidade: 'atencao',
    grupo: 'Produção',
    avaliar: (pub) => {
      const tem = textoVazio(pub.doi)
      return {
        temLacuna: tem,
        motivo: tem ? 'DOI da publicação não informado' : undefined,
      }
    },
  },
  {
    id: 'publicacao_sem_periodico',
    tabela: 'publicacoes',
    campos: ['periodico'],
    descricao: 'Publicação sem periódico',
    severidade: 'atencao',
    grupo: 'Produção',
    avaliar: (pub) => {
      const tem = textoVazio(pub.periodico)
      return {
        temLacuna: tem,
        motivo: tem ? 'Nome do periódico/revista não informado' : undefined,
      }
    },
  },
  {
    id: 'publicacao_jcr_sem_docente_vinculado',
    tabela: 'publicacoes',
    campos: ['fator_impacto_jcr', 'publicacoes_docentes'],
    descricao: 'Publicação JCR ≥ 1,0 sem docente vinculado',
    severidade: 'atencao',
    grupo: 'Produção',
    avaliar: (pub) => {
      const p = pub as any
      const jcrNum =
        p.fator_impacto_jcr !== null && p.fator_impacto_jcr !== undefined
          ? Number(p.fator_impacto_jcr)
          : null
      if (jcrNum === null || isNaN(jcrNum) || jcrNum < 1.0) {
        return { temLacuna: false }
      }
      const qtdDocentes = Array.isArray(p.publicacoes_docentes)
        ? p.publicacoes_docentes.length
        : typeof p.total_docentes_vinculados === 'number'
          ? p.total_docentes_vinculados
          : 0
      const tem = qtdDocentes === 0
      return {
        temLacuna: tem,
        motivo: tem
          ? `Publicação com JCR ${jcrNum} sem nenhum docente autor vinculado em publicações-docentes`
          : undefined,
      }
    },
  },
]

// 2. ORIENTAÇÕES
/**
 * Orientação enriquecida com os dados do discente (D-46). `consolidarRelatorioLacunas` preenche estes
 * campos; sem eles (discente não vinculado) a regra de divergência não se aplica.
 */
export type OrientacaoComDiscente = Orientacao & {
  discente_tipo_curso?: string | null
  discente_data_ingresso?: string | null
  discente_ano_conclusao?: string | null
  discente_docente_orientador_id?: number | null
  /** Cursos (Mestrado/Doutorado) distintos entre as orientações não canceladas do discente */
  discente_cursos_orientacao?: number
}

function mesAnoDifere(a: unknown, b: unknown): boolean {
  const pa = parseMesAno(a)
  const pb = parseMesAno(b)
  if (!pa) return false // o discente não tem a data: nada a comparar
  return !pb || pa.ano !== pb.ano || pa.mes !== pb.mes
}

export const REGRAS_ORIENTACOES: RegraLacuna<Orientacao>[] = [
  {
    id: 'orientacao_sem_docente',
    tabela: 'orientacoes',
    campos: ['docente_id'],
    descricao: 'Orientação sem docente vinculado',
    severidade: 'critica',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const tem =
        ori.docente_id === null || ori.docente_id === undefined || Number(ori.docente_id) <= 0
      return {
        temLacuna: tem,
        motivo: tem ? 'Docente orientador não vinculado' : undefined,
      }
    },
  },
  {
    id: 'orientacao_sem_discente',
    tabela: 'orientacoes',
    campos: ['discente_id', 'pesquisador_id'],
    descricao: 'Orientação sem discente (ou pesquisador) vinculado',
    severidade: 'critica',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      // Pós-doutorado liga a um pesquisador, não a um discente (D-55).
      const posDoc = ehTipoPosDoutorado(ori.tipo)
      const alvo = posDoc ? ori.pesquisador_id : ori.discente_id
      const tem = alvo === null || alvo === undefined || Number(alvo) <= 0
      return {
        temLacuna: tem,
        motivo: tem
          ? posDoc
            ? 'Pesquisador supervisionado não vinculado'
            : 'Discente orientado não vinculado'
          : undefined,
      }
    },
  },
  {
    id: 'orientacao_sem_periodo',
    tabela: 'orientacoes',
    campos: ['inicio'],
    descricao: 'Orientação sem período de início',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const tem = textoVazio(ori.inicio)
      return {
        temLacuna: tem,
        motivo: tem ? 'Data ou ano de início da orientação não informado' : undefined,
      }
    },
  },
  {
    id: 'orientacao_sem_termino_previsto',
    tabela: 'orientacoes',
    campos: ['fim'],
    descricao: 'Orientação de mestrado/doutorado sem término previsto',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const aplica =
        normalizarCurso(ori.tipo) !== null && !ori.cancelado && ori.status !== 'cancelado'
      const tem = aplica && textoVazio(ori.fim)
      return {
        temLacuna: tem,
        motivo: tem
          ? 'Término previsto não informado (mestrado: 24 meses; doutorado: 48 a partir do início)'
          : undefined,
      }
    },
  },
  {
    id: 'orientacao_inicio_igual_termino',
    tabela: 'orientacoes',
    campos: ['inicio', 'fim'],
    descricao: 'Orientação de mestrado/doutorado com início igual ao término',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const ini = parseMesAno(ori.inicio)
      const fim = parseMesAno(ori.fim)
      const tem =
        normalizarCurso(ori.tipo) !== null &&
        !ori.cancelado &&
        ini !== null &&
        fim !== null &&
        ini.ano === fim.ano &&
        ini.mes === fim.mes
      return {
        temLacuna: tem,
        motivo: tem
          ? `Início e término em ${exibirMesAno(ori.inicio)}: provavelmente valor provisório do Lattes; informar as datas reais`
          : undefined,
      }
    },
  },
  {
    id: 'orientacao_datas_divergentes_do_discente',
    tabela: 'orientacoes',
    campos: ['inicio', 'fim'],
    descricao: 'Orientação de mestrado/doutorado com datas diferentes do cadastro do discente',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const o = ori as OrientacaoComDiscente
      const curso = normalizarCurso(o.tipo)
      const principal =
        o.flag_orientador_principal === true ||
        (o.discente_docente_orientador_id != null &&
          o.docente_id === o.discente_docente_orientador_id)
      // Discente sem curso cadastrado: vale o curso da orientação, se ele só tem um (migração 20261209)
      const cursoDoDiscenteConfere = textoVazio(o.discente_tipo_curso)
        ? (o.discente_cursos_orientacao ?? 1) === 1
        : curso === normalizarCurso(o.discente_tipo_curso)
      if (
        curso === null ||
        !cursoDoDiscenteConfere ||
        o.cancelado ||
        o.status === 'cancelado' ||
        !principal
      ) {
        return { temLacuna: false }
      }
      const iniDifere = mesAnoDifere(o.discente_data_ingresso, o.inicio)
      const fimDifere = mesAnoDifere(o.discente_ano_conclusao, o.fim)
      const tem = iniDifere || fimDifere
      const partes: string[] = []
      if (iniDifere) {
        partes.push(
          `início ${exibirMesAno(o.inicio) || 'em branco'} (discente: ${exibirMesAno(o.discente_data_ingresso)})`,
        )
      }
      if (fimDifere) {
        partes.push(
          `término ${exibirMesAno(o.fim) || 'em branco'} (discente: ${exibirMesAno(o.discente_ano_conclusao)})`,
        )
      }
      return {
        temLacuna: tem,
        motivo: tem
          ? `Datas diferentes do cadastro do discente: ${partes.join('; ')}. Ajuste em Discentes (a orientação acompanha)`
          : undefined,
      }
    },
  },
  {
    id: 'orientacao_termino_proximo',
    tabela: 'orientacoes',
    campos: ['fim'],
    descricao: 'Orientação de mestrado/doutorado com término previsto nos próximos 3 meses',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (ori) => {
      const fim = parseMesAno(ori.fim)
      if (
        normalizarCurso(ori.tipo) === null ||
        ori.cancelado ||
        ori.status === 'cancelado' ||
        !fim
      ) {
        return { temLacuna: false }
      }
      const hoje = new Date()
      const mesesAte = fim.ano * 12 + fim.mes - (hoje.getFullYear() * 12 + hoje.getMonth() + 1)
      // Mês atual ou anterior já concluiu (D-29). Nos 3 meses seguintes ainda dá tempo de prorrogar.
      const tem = !mesAnoAtingido(ori.fim, hoje) && mesesAte >= 1 && mesesAte <= 3
      return {
        temLacuna: tem,
        motivo: tem
          ? `Conclui em ${exibirMesAno(ori.fim)}. Se houver prorrogação, altere o término antes dessa data`
          : undefined,
      }
    },
  },
]

// 3. PROJETOS DE PESQUISA
export const REGRAS_PROJETOS_PESQUISA: RegraLacuna<ProjetoPesquisa>[] = [
  {
    id: 'projeto_sem_coordenador',
    tabela: 'projetos_pesquisa',
    campos: ['coordenador_id'],
    descricao: 'Projeto sem coordenador vinculado',
    severidade: 'critica',
    grupo: 'Acadêmico',
    avaliar: (proj) => {
      const tem =
        proj.coordenador_id === null ||
        proj.coordenador_id === undefined ||
        Number(proj.coordenador_id) <= 0
      return {
        temLacuna: tem,
        motivo: tem ? 'Docente coordenador do projeto não vinculado' : undefined,
      }
    },
  },
  {
    id: 'projeto_sem_periodo',
    tabela: 'projetos_pesquisa',
    campos: ['inicio'],
    descricao: 'Projeto sem período de início',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (proj) => {
      const tem = textoVazio(proj.inicio)
      return {
        temLacuna: tem,
        motivo: tem ? 'Data ou ano de início do projeto não informado' : undefined,
      }
    },
  },
  {
    id: 'projeto_financiado_sem_orgao_fomento',
    tabela: 'projetos_pesquisa',
    campos: ['financiamento', 'orgao_fomento'],
    descricao: 'Projeto financiado sem órgão de fomento',
    severidade: 'atencao',
    grupo: 'Acadêmico',
    avaliar: (proj) => {
      const tem = Boolean(proj.financiamento) && textoVazio(proj.orgao_fomento)
      return {
        temLacuna: tem,
        motivo: tem
          ? 'Projeto marcado como financiado mas sem órgão de fomento informado'
          : undefined,
      }
    },
  },
]

// 5. EVENTOS
export const REGRAS_EVENTOS: RegraLacuna<Evento>[] = [
  {
    id: 'evento_sem_docente',
    tabela: 'eventos',
    campos: ['docente'],
    descricao: 'Evento sem vinculação de docente',
    severidade: 'critica',
    grupo: 'Difusão',
    avaliar: (ev) => {
      const tem = textoVazio(ev.docente)
      return {
        temLacuna: tem,
        motivo: tem ? 'Docente participante não informado no evento' : undefined,
      }
    },
  },
  {
    id: 'evento_sem_data',
    tabela: 'eventos',
    campos: ['local_data'],
    descricao: 'Evento sem local/data informada',
    severidade: 'atencao',
    grupo: 'Difusão',
    avaliar: (ev) => {
      const tem = textoVazio(ev.local_data)
      return {
        temLacuna: tem,
        motivo: tem ? 'Local ou data do evento não preenchido' : undefined,
      }
    },
  },
]

// 6. MOBILIDADE
export const REGRAS_MOBILIDADE: RegraLacuna<Mobilidade>[] = [
  {
    id: 'mobilidade_sem_pessoa',
    tabela: 'mobilidade_docente',
    campos: ['nome'],
    descricao: 'Mobilidade sem docente/discente vinculado',
    severidade: 'critica',
    grupo: 'Difusão',
    avaliar: (mob) => {
      const tem = textoVazio(mob.nome)
      return {
        temLacuna: tem,
        motivo: tem ? 'Nome do docente ou discente em mobilidade não informado' : undefined,
      }
    },
  },
  {
    id: 'mobilidade_sem_periodo',
    tabela: 'mobilidade_docente',
    campos: ['periodo'],
    descricao: 'Mobilidade sem período',
    severidade: 'atencao',
    grupo: 'Difusão',
    avaliar: (mob) => {
      const tem = textoVazio(mob.periodo)
      return {
        temLacuna: tem,
        motivo: tem ? 'Período da mobilidade acadêmica não informado' : undefined,
      }
    },
  },
]

// 7. PATENTES
export const REGRAS_PATENTES: RegraLacuna<Patente>[] = [
  {
    id: 'patente_sem_autores',
    tabela: 'patentes',
    campos: ['autores'],
    descricao: 'Patente sem inventores/vinculação',
    severidade: 'critica',
    grupo: 'Produção',
    avaliar: (pat) => {
      const tem = textoVazio(pat.autores)
      return {
        temLacuna: tem,
        motivo: tem ? 'Inventores/autores da patente não cadastrados' : undefined,
      }
    },
  },
  {
    id: 'patente_sem_deposito',
    tabela: 'patentes',
    campos: ['inpi'],
    descricao: 'Patente sem número de depósito (INPI)',
    severidade: 'atencao',
    grupo: 'Produção',
    avaliar: (pat) => {
      const tem = textoVazio(pat.inpi)
      return {
        temLacuna: tem,
        motivo: tem ? 'Número de processo/depósito no INPI não informado' : undefined,
      }
    },
  },
]

// 8. PREMIAÇÕES
export const REGRAS_PREMIACOES: RegraLacuna<Premiacao>[] = [
  {
    id: 'premiacao_sem_premiado',
    tabela: 'premiacoes',
    campos: ['nome_premiado'],
    descricao: 'Premiação sem premiado vinculado',
    severidade: 'critica',
    grupo: 'Difusão',
    avaliar: (prem) => {
      const tem = textoVazio(prem.nome_premiado)
      return {
        temLacuna: tem,
        motivo: tem ? 'Nome do docente ou discente premiado não informado' : undefined,
      }
    },
  },
  {
    id: 'premiacao_sem_ano',
    tabela: 'premiacoes',
    campos: ['ano'],
    descricao: 'Premiação sem ano',
    severidade: 'atencao',
    grupo: 'Difusão',
    avaliar: (prem) => {
      const tem = anoInvalido(prem.ano)
      return {
        temLacuna: tem,
        motivo: tem ? 'Ano da concessão do prêmio não informado ou inválido' : undefined,
      }
    },
  },
]

// 9. PRODUÇÃO TÉCNICA
export const REGRAS_PRODUCAO_TECNICA: RegraLacuna<ProducaoTecnica>[] = [
  {
    id: 'producao_tecnica_sem_autores',
    tabela: 'producao_tecnica',
    campos: ['autores'],
    descricao: 'Produção técnica sem autores vinculados',
    severidade: 'critica',
    grupo: 'Produção',
    avaliar: (pt) => {
      const tem = textoVazio(pt.autores)
      return {
        temLacuna: tem,
        motivo: tem ? 'Autores/desenvolvedores da produção técnica não informados' : undefined,
      }
    },
  },
]

export const TODAS_AS_REGRAS = [
  ...REGRAS_DOCENTES,
  ...REGRAS_DISCENTES,
  ...REGRAS_PUBLICACOES,
  ...REGRAS_ORIENTACOES,
  ...REGRAS_PROJETOS_PESQUISA,
  ...REGRAS_EVENTOS,
  ...REGRAS_MOBILIDADE,
  ...REGRAS_PATENTES,
  ...REGRAS_PREMIACOES,
  ...REGRAS_PRODUCAO_TECNICA,
]

export function extrairNomeRegistro(registro: any): string {
  if (!registro) return 'Registro'
  if (registro.nome) return String(registro.nome)
  if (registro.titulo) return String(registro.titulo)
  if (registro.titulo_trabalho) return String(registro.titulo_trabalho)
  if (registro.evento) return String(registro.evento)
  if (registro.tipo && registro.inicio) return `${registro.tipo} (${exibirMesAno(registro.inicio)})`
  return `ID ${registro.id}`
}

export function avaliarColecao<T extends { id: number; [key: string]: any }>(
  registros: T[],
  regras: RegraLacuna<T>[],
): {
  resumo: ResumoRegraLacuna[]
  lacunas: DetalheRegraLacuna[]
} {
  const resumo: ResumoRegraLacuna[] = []
  const lacunas: DetalheRegraLacuna[] = []
  const total = registros.length

  for (const regra of regras) {
    const pendentes = []
    for (const reg of registros) {
      const resultado = regra.avaliar(reg)
      if (resultado.temLacuna) {
        pendentes.push({
          id: reg.id,
          nome: extrairNomeRegistro(reg),
          motivo: resultado.motivo || regra.descricao,
        })
      }
    }

    resumo.push({
      grupo: regra.grupo,
      tabela: regra.tabela,
      regra_id: regra.id,
      descricao: regra.descricao,
      severidade: regra.severidade,
      total_registros: total,
      total_lacunas: pendentes.length,
    })

    lacunas.push({
      regra_id: regra.id,
      severidade: regra.severidade,
      grupo: regra.grupo,
      registros: pendentes,
    })
  }

  return { resumo, lacunas }
}

export interface DadosConsolidacaoLacunas {
  docentes?: Docente[]
  discentes?: Discente[]
  publicacoes?: Publicacao[]
  orientacoes?: Orientacao[]
  projetos_pesquisa?: ProjetoPesquisa[]
  eventos?: Evento[]
  mobilidade_docente?: Mobilidade[]
  patentes?: Patente[]
  premiacoes?: Premiacao[]
  producao_tecnica?: ProducaoTecnica[]
  docentes_linhas?: Array<{ docente_id: number; linha_id: number }>
  projetos_participantes?: Array<{ projeto_id: number; docente_id: number }>
  projetos_discentes?: Array<{ projeto_id: number; discente_id: number }>
  publicacoes_docentes?: Array<{ publicacao_id: number; docente_id: number }>
  dataGeracao?: string
}

export function consolidarRelatorioLacunas(
  params: DadosConsolidacaoLacunas,
): RelatorioLacunasResposta {
  const {
    docentes = [],
    discentes = [],
    publicacoes = [],
    orientacoes = [],
    projetos_pesquisa = [],
    eventos = [],
    mobilidade_docente = [],
    patentes = [],
    premiacoes = [],
    producao_tecnica = [],
    docentes_linhas = [],
    projetos_participantes = [],
    projetos_discentes = [],
    publicacoes_docentes = [],
    dataGeracao,
  } = params

  // Enriquecer docentes com contagens estruturadas se fornecidas
  const mapaDocLinhas = new Map<number, number>()
  for (const dl of docentes_linhas) {
    mapaDocLinhas.set(dl.docente_id, (mapaDocLinhas.get(dl.docente_id) || 0) + 1)
  }

  const mapaDocParticipacoes = new Map<number, number>()
  for (const pp of projetos_participantes) {
    mapaDocParticipacoes.set(pp.docente_id, (mapaDocParticipacoes.get(pp.docente_id) || 0) + 1)
  }

  const mapaDocCoordenacoes = new Map<number, number>()
  for (const pr of projetos_pesquisa) {
    if (pr.coordenador_id) {
      mapaDocCoordenacoes.set(
        pr.coordenador_id,
        (mapaDocCoordenacoes.get(pr.coordenador_id) || 0) + 1,
      )
    }
  }

  const mapaPubDocentes = new Map<number, number>()
  for (const pd of publicacoes_docentes) {
    mapaPubDocentes.set(pd.publicacao_id, (mapaPubDocentes.get(pd.publicacao_id) || 0) + 1)
  }

  const mapaDiscProjetos = new Map<number, number>()
  for (const pd of projetos_discentes) {
    mapaDiscProjetos.set(pd.discente_id, (mapaDiscProjetos.get(pd.discente_id) || 0) + 1)
  }

  const docentesAvaliados = docentes.map((d: any) => ({
    ...d,
    total_linhas:
      typeof d.total_linhas === 'number'
        ? d.total_linhas
        : (mapaDocLinhas.get(d.id) ??
          (Array.isArray(d.docentes_linhas) ? d.docentes_linhas.length : 0)),
    total_participacoes_projetos:
      typeof d.total_participacoes_projetos === 'number'
        ? d.total_participacoes_projetos
        : (mapaDocParticipacoes.get(d.id) ??
          (Array.isArray(d.projetos_participantes) ? d.projetos_participantes.length : 0)),
    total_projetos_coordenados:
      typeof d.total_projetos_coordenados === 'number'
        ? d.total_projetos_coordenados
        : (mapaDocCoordenacoes.get(d.id) ??
          (Array.isArray(d.projetos_coordenados) ? d.projetos_coordenados.length : 0)),
  }))

  const publicacoesAvaliadas = publicacoes.map((p: any) => ({
    ...p,
    total_docentes_vinculados:
      typeof p.total_docentes_vinculados === 'number'
        ? p.total_docentes_vinculados
        : (mapaPubDocentes.get(p.id) ??
          (Array.isArray(p.publicacoes_docentes) ? p.publicacoes_docentes.length : 0)),
  }))

  const discentesAvaliados = discentes.map((d: any) => ({
    ...d,
    total_projetos_vinculados:
      typeof d.total_projetos_vinculados === 'number'
        ? d.total_projetos_vinculados
        : (mapaDiscProjetos.get(d.id) ??
          (Array.isArray(d.projetos_discentes) ? d.projetos_discentes.length : 0)),
  }))

  const resDocentes = avaliarColecao(docentesAvaliados, REGRAS_DOCENTES)
  const resDiscentes = avaliarColecao(discentesAvaliados, REGRAS_DISCENTES)
  const resPublicacoes = avaliarColecao(publicacoesAvaliadas, REGRAS_PUBLICACOES)
  const mapaDiscentes = new Map<number, any>(discentes.map((d: any) => [d.id, d]))
  const cursosPorDiscente = new Map<number, Set<string>>()
  for (const o of orientacoes as any[]) {
    const curso = normalizarCurso(o.tipo)
    if (o.discente_id == null || curso === null || o.cancelado || o.status === 'cancelado') continue
    if (!cursosPorDiscente.has(o.discente_id)) cursosPorDiscente.set(o.discente_id, new Set())
    cursosPorDiscente.get(o.discente_id)!.add(curso)
  }
  const orientacoesAvaliadas = orientacoes.map((o: any) => {
    const d = o.discente_id != null ? mapaDiscentes.get(o.discente_id) : undefined
    if (!d) return o
    return {
      ...o,
      discente_cursos_orientacao: cursosPorDiscente.get(o.discente_id)?.size ?? 0,
      discente_tipo_curso: d.tipo_curso,
      discente_data_ingresso: d.data_ingresso,
      discente_ano_conclusao: d.ano_conclusao,
      discente_docente_orientador_id: d.docente_orientador_id,
    }
  })
  const resOrientacoes = avaliarColecao(orientacoesAvaliadas, REGRAS_ORIENTACOES)
  const resProjetos = avaliarColecao(projetos_pesquisa, REGRAS_PROJETOS_PESQUISA)
  const resEventos = avaliarColecao(eventos, REGRAS_EVENTOS)
  const resMobilidade = avaliarColecao(mobilidade_docente, REGRAS_MOBILIDADE)
  const resPatentes = avaliarColecao(patentes, REGRAS_PATENTES)
  const resPremiacoes = avaliarColecao(premiacoes, REGRAS_PREMIACOES)
  const resProducaoTecnica = avaliarColecao(producao_tecnica, REGRAS_PRODUCAO_TECNICA)

  return {
    gerado_em: dataGeracao || new Date().toISOString(),
    resumo: [
      ...resDocentes.resumo,
      ...resDiscentes.resumo,
      ...resPublicacoes.resumo,
      ...resOrientacoes.resumo,
      ...resProjetos.resumo,
      ...resEventos.resumo,
      ...resMobilidade.resumo,
      ...resPatentes.resumo,
      ...resPremiacoes.resumo,
      ...resProducaoTecnica.resumo,
    ],
    lacunas: [
      ...resDocentes.lacunas,
      ...resDiscentes.lacunas,
      ...resPublicacoes.lacunas,
      ...resOrientacoes.lacunas,
      ...resProjetos.lacunas,
      ...resEventos.lacunas,
      ...resMobilidade.lacunas,
      ...resPatentes.lacunas,
      ...resPremiacoes.lacunas,
      ...resProducaoTecnica.lacunas,
    ],
  }
}

/**
 * Identifica se uma orientação do Lattes é de aluno do P²CEM (D-43).
 *
 * O Lattes informa, em cada orientação, a instituição e o curso do orientado. Orientação de
 * mestrado ou doutorado de OUTRO programa (coorientação ou orientação principal) não entra no
 * sistema: o PDQ e o Critério I contariam alunos que não se submetem às regras do P²CEM.
 *
 * Iniciação científica e graduação não passam por esta regra (o curso do aluno é de graduação).
 */

/** Códigos de curso do P²CEM no Lattes (o código mudou entre cadastros antigos e atuais). */
export const CODIGOS_CURSO_PPG = ['60045698', '90000031']

/** Código da UFS no Lattes. */
const CODIGO_INSTITUICAO_UFS = '007000000008'

function normalizar(texto: string | null | undefined): string {
  return (texto || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export interface DadosProgramaOrientado {
  curso?: string | null
  codigoCurso?: string | null
  instituicao?: string | null
  codigoInstituicao?: string | null
}

function ehUfs(inst: string, codigoInst: string): boolean {
  if (codigoInst) return codigoInst === CODIGO_INSTITUICAO_UFS
  return /sergipe|\bufs\b/.test(inst)
}

/**
 * `true` quando o aluno é do P²CEM ou quando o currículo não diz de que programa ele é (nesse
 * caso o import mantém a orientação e avisa, em vez de descartar dado possivelmente válido).
 */
export function orientadoEhDoPrograma(dados: DadosProgramaOrientado): boolean {
  const curso = normalizar(dados.curso)
  const codigoCurso = (dados.codigoCurso || '').trim()
  const inst = normalizar(dados.instituicao)
  const codigoInst = (dados.codigoInstituicao || '').trim()

  const semInformacao = !curso && !codigoCurso
  if (semInformacao) return true

  // Outra instituição: nunca é o P²CEM, ainda que o curso tenha o mesmo nome
  if ((inst || codigoInst) && !ehUfs(inst, codigoInst)) return false

  if (codigoCurso && CODIGOS_CURSO_PPG.includes(codigoCurso)) return true
  // Cobre "Ciência e Engenharia de Materiais", com ou sem "Mestrado em"/"Doutorado em"
  if (curso.includes('engenharia de materiais')) return true
  // Siglas usadas no cadastro do programa (PPG-DCEM, DCEM, P2CEM)
  if (/(^|[^a-z0-9])(ppg-?dcem|dcem|p2cem)([^a-z0-9]|$)/.test(curso.replace('²', '2'))) return true
  return false
}

/** Só mestrado, doutorado e pós-doutorado são comparados com o programa. */
export function tipoExigePrograma(tipo: string): boolean {
  return tipo === 'MESTRADO' || tipo === 'DOUTORADO' || tipo === 'POS-DOUTORADO'
}

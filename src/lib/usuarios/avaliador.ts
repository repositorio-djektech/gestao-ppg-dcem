/**
 * Docentes avaliadores (D-54, H-42).
 *
 * O docente avaliador mantém o papel `docente`; a marca `profiles.avaliador` só acrescenta a vista
 * ampla somente leitura: ele deixa de ter a visão restrita de D-25/D-27 e lê os dados de todos os
 * docentes. A escrita continua a do docente (só nos próprios registros) e os dados pessoais seguem
 * restritos. Com o login dos docentes fechado (D-47) ele entra, mas só lê: vale como `capes`.
 */
import type { Role } from '@/types/database'

export const ROTULO_AVALIADOR = 'Avaliador'
export const ROTULO_DOCENTE_AVALIADOR = 'Docente · Avaliador'

/** A marca de avaliador só vale para o papel docente. */
export function ehDocenteAvaliador(
  role: string | null | undefined,
  avaliador: boolean | null | undefined,
): boolean {
  return role === 'docente' && avaliador === true
}

/**
 * Papel que vale na interface. Igual ao papel do perfil, exceto o docente avaliador com o login
 * dos docentes fechado (D-47): ele entra, lê tudo e não escreve, como o papel `capes`. O banco
 * aplica a mesma regra em `get_user_role()`.
 */
export function papelEfetivo(
  role: Role | null,
  avaliador: boolean | null | undefined,
  loginDocentesFechado: boolean,
): Role | null {
  if (ehDocenteAvaliador(role, avaliador) && loginDocentesFechado) return 'capes'
  return role
}

/**
 * Visão restrita do docente (D-25/D-27): só o docente comum a tem. O avaliador, a coordenação e o
 * papel `capes` veem tudo. Use nos FILTROS DE LEITURA; para escrever, o avaliador vale como docente.
 * Sem papel carregado devolve false: quem chama já espera o papel antes de montar a lista.
 */
export function visaoRestritaDoDocente(
  role: string | null | undefined,
  avaliador: boolean | null | undefined,
): boolean {
  return role === 'docente' && avaliador !== true
}

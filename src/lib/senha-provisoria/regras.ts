import type { Role } from '@/types/database'

/** Senha nova: mínimo de caracteres (o mesmo do cadastro na tela de Login). */
export const SENHA_MIN = 8

/** Quem gera senha provisória e dispensa pedidos: suporte e coordenador (D-48). */
export function podeGerarSenhaProvisoria(role: Role | null | undefined): boolean {
  return role === 'suporte' || role === 'coordenador'
}

/** Quem recebe senha provisória: só docente e auxiliar, nunca a própria conta (D-48). */
export function podeReceberSenhaProvisoria(alvo: { role: string }, ehVoce: boolean): boolean {
  return !ehVoce && (alvo.role === 'docente' || alvo.role === 'auxiliar')
}

/**
 * Troca obrigatória (D-48): `senha_provisoria_em` preenchida em docente, auxiliar ou avaliador.
 * Suporte e coordenador nunca ficam presos (o banco também ignora a marca neles).
 */
export function trocaDeSenhaObrigatoria(
  perfil: { role?: string | null; senha_provisoria_em?: string | null } | null | undefined,
): boolean {
  if (!perfil?.senha_provisoria_em) return false
  return perfil.role !== 'suporte' && perfil.role !== 'coordenador'
}

/** Valida a senha nova. Devolve a mensagem de erro, ou null se estiver tudo certo. */
export function validarNovaSenha(
  senhaAtual: string,
  novaSenha: string,
  confirmacao: string,
): string | null {
  if (!senhaAtual) return 'Informe a senha atual.'
  if (novaSenha.length < SENHA_MIN)
    return `A nova senha deve ter no mínimo ${SENHA_MIN} caracteres.`
  if (novaSenha !== confirmacao) return 'As senhas não coincidem.'
  if (novaSenha === senhaAtual) return 'A nova senha precisa ser diferente da atual.'
  return null
}

const ASSUNTO = 'Senha provisória de acesso ao sistema do P²CEM'

interface Dados {
  email: string
  nome: string
  senha: string
}

/**
 * Link `mailto:` para a coordenação enviar a senha provisória ao e-mail da pessoa.
 * Abre o programa de e-mail padrão; nada passa por servidor nosso. A senha só vai por e-mail
 * porque é provisória: o sistema obriga a troca no primeiro acesso e não libera nenhum dado antes.
 */
export function linkEnviarSenhaPorEmail({ email, nome, senha }: Dados): string {
  const corpo =
    `Olá, ${nome}.\n\n` +
    `Sua senha provisória de acesso é: ${senha}\n\n` +
    'Ao entrar, o sistema vai pedir que você crie uma nova senha. ' +
    'Não compartilhe esta senha com ninguém.\n'
  return `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent(ASSUNTO)}&body=${encodeURIComponent(corpo)}`
}

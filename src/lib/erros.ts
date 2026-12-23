/**
 * Erro de regra de negócio que a tela mostra ao usuário como está escrito (D-52). Outros erros
 * (banco, rede) continuam com a mensagem genérica "Erro ao salvar", sem vazar texto técnico.
 */
export class ErroDeValidacao extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeValidacao'
  }
}

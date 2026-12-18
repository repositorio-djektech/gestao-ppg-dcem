/**
 * Gera a senha provisória (H-37, D-48). Roda no servidor (Edge Function), nunca no navegador.
 * Sem I, O, l, o, 0 e 1, para a coordenação ler e ditar sem confundir caracteres.
 * Formato: 12 caracteres em grupos de 4 ("Xk7p-Rm3w-Qa9d"), com maiúscula, minúscula e número.
 * Módulo PURO (sem imports): os testes do front o importam direto.
 */
const MAIUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const MINUSCULAS = 'abcdefghijkmnpqrstuvwxyz'
const NUMEROS = '23456789'
const ALFABETO = MAIUSCULAS + MINUSCULAS + NUMEROS

export const TAMANHO_SENHA_PROVISORIA = 12

/** Sorteio sem viés: descarta os bytes que não cabem num múltiplo exato do alfabeto. */
function sortearCaracteres(quantidade: number): string {
  const limite = 256 - (256 % ALFABETO.length)
  let saida = ''
  while (saida.length < quantidade) {
    for (const byte of crypto.getRandomValues(new Uint8Array(quantidade * 2))) {
      if (byte < limite && saida.length < quantidade) saida += ALFABETO[byte % ALFABETO.length]
    }
  }
  return saida
}

export function gerarSenhaProvisoria(): string {
  for (;;) {
    const bruta = sortearCaracteres(TAMANHO_SENHA_PROVISORIA)
    if (/[A-Z]/.test(bruta) && /[a-z]/.test(bruta) && /[0-9]/.test(bruta)) {
      return bruta.match(/.{4}/g)!.join('-')
    }
  }
}

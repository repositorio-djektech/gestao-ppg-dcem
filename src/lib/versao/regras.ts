/** Aviso de versão nova (H-46, D-59): quando recarregar sozinho e quando só avisar. */

export const INTERVALO_VERSAO_MS = 5 * 60_000
export const CHAVE_RECARGA = 'ppg-versao-recarregada'

/** Versão publicada no servidor, ou null se não der para saber (sem rede, resposta inválida). */
export async function buscarVersaoPublicada(buscar: typeof fetch = fetch): Promise<string | null> {
  try {
    const resposta = await buscar('/version.json', { cache: 'no-store' })
    if (!resposta.ok) return null
    const { versao } = (await resposta.json()) as { versao?: unknown }
    return typeof versao === 'string' && versao ? versao : null
  } catch {
    return null
  }
}

/** Recarga automática no máximo uma vez por versão, para nunca ficar recarregando sem parar. */
export function podeRecarregarSozinho(
  versaoNova: string,
  armazenamento: Pick<Storage, 'getItem'>,
): boolean {
  try {
    return armazenamento.getItem(CHAVE_RECARGA) !== versaoNova
  } catch {
    return false
  }
}

export function recarregar(versaoNova: string): void {
  try {
    sessionStorage.setItem(CHAVE_RECARGA, versaoNova)
  } catch {
    // sem armazenamento: a recarga automática já fica desligada por podeRecarregarSozinho
  }
  window.location.reload()
}

/** Na tela de login só recarrega sozinho se nada foi digitado. */
export function haCampoPreenchido(raiz: ParentNode = document): boolean {
  return Array.from(raiz.querySelectorAll<HTMLInputElement>('input')).some(
    (campo) =>
      !['checkbox', 'radio', 'hidden', 'submit', 'button'].includes(campo.type) && campo.value,
  )
}

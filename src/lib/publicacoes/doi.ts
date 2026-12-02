/**
 * Endereço web de um DOI. Aceita o DOI puro (`10.1000/xyz`), com prefixo (`doi:`), ou já como URL
 * (`https://doi.org/...`, ou o endereço da editora). Vazio ou sem forma de DOI/URL vira null.
 */
export function urlDoi(doi: string | null | undefined): string | null {
  const texto = String(doi ?? '').trim()
  if (!texto) return null
  if (/^https?:\/\//i.test(texto)) return texto
  const puro = texto.replace(/^doi:\s*/i, '').replace(/^(dx\.)?doi\.org\//i, '')
  return /^10\.\d{4,9}\//.test(puro) ? `https://doi.org/${puro}` : null
}

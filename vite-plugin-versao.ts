import type { Plugin } from 'vite'

/** Identificador da publicação: o commit na Vercel; fora dela, o instante da geração. */
export const VERSAO_APP = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())

/** Publica `version.json` junto do site, para o app aberto saber que há versão nova (D-59). */
export function pluginVersao(): Plugin {
  return {
    name: 'ppg-versao',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ versao: VERSAO_APP }),
      })
    },
  }
}

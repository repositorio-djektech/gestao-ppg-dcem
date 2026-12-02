import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { BadgeCategoriaDocente } from './BadgeCategoriaDocente'

describe('BadgeCategoriaDocente', () => {
  it('aceita a chave ou o rótulo e usa o molde de cada categoria', () => {
    const perm = renderToString(<BadgeCategoriaDocente categoria="permanente" />)
    expect(perm).toContain('Permanente')
    expect(perm).toContain('bg-blue-100')
    expect(renderToString(<BadgeCategoriaDocente categoria="Colaborador" />)).toContain(
      'bg-amber-50',
    )
  })
  it('sem categoria: nada por padrão, badge cinza quando pedido', () => {
    expect(renderToString(<BadgeCategoriaDocente categoria={null} />)).toBe('')
    expect(renderToString(<BadgeCategoriaDocente categoria="Sem categoria" />)).toBe('')
    expect(
      renderToString(<BadgeCategoriaDocente categoria={undefined} mostrarSemCategoria />),
    ).toContain('Sem categoria')
  })
})

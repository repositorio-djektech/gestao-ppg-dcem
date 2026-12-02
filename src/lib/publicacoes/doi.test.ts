import { describe, it, expect } from 'vitest'
import { urlDoi } from './doi'

describe('urlDoi', () => {
  it('monta o endereço a partir do DOI puro', () => {
    expect(urlDoi('10.1016/j.matdes.2020.108900')).toBe(
      'https://doi.org/10.1016/j.matdes.2020.108900',
    )
  })
  it('aceita prefixo doi: e doi.org sem protocolo', () => {
    expect(urlDoi('doi: 10.1000/abc')).toBe('https://doi.org/10.1000/abc')
    expect(urlDoi('doi.org/10.1000/abc')).toBe('https://doi.org/10.1000/abc')
  })
  it('mantém a URL completa como está', () => {
    expect(urlDoi('https://doi.org/10.1000/abc')).toBe('https://doi.org/10.1000/abc')
    expect(urlDoi('http://www.sciencedirect.com/x')).toBe('http://www.sciencedirect.com/x')
  })
  it('vazio ou texto sem forma de DOI não gera link', () => {
    expect(urlDoi('')).toBeNull()
    expect(urlDoi(null)).toBeNull()
    expect(urlDoi('não informado')).toBeNull()
  })
})

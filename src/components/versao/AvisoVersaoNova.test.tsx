import { act, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AvisoVersaoNova } from './AvisoVersaoNova'
import * as regras from '@/lib/versao/regras'
import { CHAVE_RECARGA } from '@/lib/versao/regras'

const recarregar = vi.spyOn(regras, 'recarregar').mockImplementation(() => {})

function publicar(versao: string | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: versao !== null, json: async () => ({ versao }) })),
  )
}

function Voltar() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>voltar</button>
}

async function abrir(rotas: string[], conteudo: React.ReactNode = null) {
  render(
    <MemoryRouter initialEntries={rotas}>
      <AvisoVersaoNova versaoAtual="v1" />
      <Link to="/outra">outra página</Link>
      <Voltar />
      <Routes>
        <Route path="/login" element={conteudo} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}

describe('AvisoVersaoNova (H-46)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    recarregar.mockClear()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('não faz nada na mesma versão nem sem resposta do servidor', async () => {
    publicar('v1')
    await abrir(['/'])
    publicar(null)
    await abrir(['/login'])
    expect(screen.queryByText(/Nova versão/)).toBeNull()
    expect(recarregar).not.toHaveBeenCalled()
  })

  it('parado numa tela, só avisa e atualiza no botão', async () => {
    publicar('v2')
    await abrir(['/docentes'])
    expect(screen.getByText(/Nova versão/)).toBeTruthy()
    expect(recarregar).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    expect(recarregar).toHaveBeenCalledWith('v2')
  })

  it('recarrega ao mudar de página', async () => {
    publicar('v2')
    await abrir(['/docentes'])
    await act(async () => fireEvent.click(screen.getByText('outra página')))
    expect(recarregar).toHaveBeenCalledWith('v2')
  })

  it('não recarrega no botão voltar', async () => {
    publicar('v2')
    await abrir(['/a', '/b'])
    await act(async () => fireEvent.click(screen.getByText('voltar')))
    expect(recarregar).not.toHaveBeenCalled()
  })

  it('recarrega sozinho no login vazio', async () => {
    publicar('v2')
    await abrir(['/login'], <input aria-label="usuário" />)
    expect(recarregar).toHaveBeenCalledWith('v2')
  })

  it('não apaga o que foi digitado no login', async () => {
    publicar('v2')
    await abrir(['/login'], <input aria-label="usuário" defaultValue="alguem" />)
    expect(recarregar).not.toHaveBeenCalled()
  })

  it('não repete a recarga automática da mesma versão', async () => {
    sessionStorage.setItem(CHAVE_RECARGA, 'v2')
    publicar('v2')
    await abrir(['/login'])
    expect(recarregar).not.toHaveBeenCalled()
    expect(screen.getByText(/Nova versão/)).toBeTruthy()
  })
})

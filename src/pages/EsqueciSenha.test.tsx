import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const solicitar = vi.hoisted(() => vi.fn())
vi.mock('@/services/senhas', () => ({ solicitarResetSenha: solicitar }))

import EsqueciSenha from './EsqueciSenha'

function montar() {
  return render(
    <MemoryRouter>
      <EsqueciSenha />
    </MemoryRouter>,
  )
}
const campo = () => screen.getByLabelText('E-mail ou CPF') as HTMLInputElement
const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))

describe('EsqueciSenha (D-48)', () => {
  beforeEach(() => {
    solicitar.mockReset()
  })

  it('envia o e-mail e mostra a resposta neutra', async () => {
    solicitar.mockResolvedValue(undefined)
    montar()
    fireEvent.change(campo(), { target: { value: 'maria@ufs.br' } })
    enviar()
    await waitFor(() => expect(solicitar).toHaveBeenCalledWith('maria@ufs.br'))
    expect((await screen.findByRole('status')).textContent).toMatch(/Se os dados informados/)
  })

  it('CPF: mascara ao digitar e envia só os 11 dígitos', async () => {
    solicitar.mockResolvedValue(undefined)
    montar()
    fireEvent.change(campo(), { target: { value: '12345678901' } })
    expect(campo().value).toBe('123.456.789-01')
    enviar()
    await waitFor(() => expect(solicitar).toHaveBeenCalledWith('12345678901'))
  })

  it('CPF incompleto não envia', () => {
    montar()
    fireEvent.change(campo(), { target: { value: '123456' } })
    enviar()
    expect(solicitar).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(/CPF completo/)
  })

  it('a resposta é a mesma para qualquer identificador (nada revela se a conta existe)', async () => {
    solicitar.mockResolvedValue(undefined)
    montar()
    fireEvent.change(campo(), { target: { value: 'ninguem@exemplo.com' } })
    enviar()
    expect((await screen.findByRole('status')).textContent).toMatch(
      /Se os dados informados corresponderem a uma conta de docente, auxiliar ou coordenação/,
    )
  })

  it('falha de envio mostra o erro e mantém o formulário', async () => {
    solicitar.mockImplementation(async () => {
      throw new Error('Não foi possível enviar o pedido.')
    })
    montar()
    fireEvent.change(campo(), { target: { value: 'maria@ufs.br' } })
    enviar()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Não foi possível/)
    expect(screen.queryByRole('status')).toBeNull()
  })
})

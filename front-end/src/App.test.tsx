import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import App from './App'

const button = (name: string | RegExp) => screen.findByRole('button', { name })

async function login(email: string, password: string) {
  await userEvent.type(await screen.findByLabelText('E-mail'), email)
  await userEvent.type(screen.getByLabelText('Senha'), password)
  await userEvent.click(await button('Entrar'))
}

/** Uma quarta-feira do ano que vem, para o teste não vencer com o tempo. */
function nextYearWednesday() {
  const date = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 2, 1, 12))
  while (date.getUTCDay() !== 3) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

it('avisa quando a senha está errada', async () => {
  render(<App />)
  await login('ana@email.com', 'errada')
  expect((await screen.findByRole('alert')).textContent).toMatch('E-mail ou senha incorretos')
})

it('não abre o painel administrativo sem login', async () => {
  window.history.replaceState(null, '', '/admin')
  render(<App />)
  await button('Entrar')
  expect(screen.queryByText('Livro de reservas')).toBeNull()
})

it('cliente reserva uma mesa e o administrador confirma', async () => {
  render(<App />)
  await login('ana@email.com', '123456')

  await userEvent.click(await button('Reservar mesa'))
  fireEvent.change(await screen.findByLabelText('Data'), { target: { value: nextYearWednesday() } })
  await userEvent.click(screen.getByLabelText('20:30'))
  await userEvent.click(await button('Uma pessoa a mais'))
  await userEvent.click(await button('Reservar mesa'))

  await screen.findByText('Sua próxima reserva')
  expect(screen.getByText('Às 20:30, mesa para 3 pessoas')).toBeTruthy()
  expect(screen.getByText('A confirmar')).toBeTruthy()

  await userEvent.click(await button('Sair'))
  await login('admin@nobre.com', 'admin123')
  await screen.findByText('Livro de reservas')
  await button(/^Confirmadas 1$/)

  // A lista segue a ordem das datas, então a reserva nova é a última.
  const confirmButtons = await screen.findAllByRole('button', { name: 'Confirmar' })
  await userEvent.click(confirmButtons[confirmButtons.length - 1])
  await button(/^Confirmadas 2$/)
})

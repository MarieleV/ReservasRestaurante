import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { ADMIN, ANA, createFakeApi } from './test/fakeApi'

let fakeApi: ReturnType<typeof createFakeApi>

beforeEach(() => {
  fakeApi = createFakeApi()
  vi.stubGlobal('fetch', fakeApi.fetch)
})

const button = (name: string | RegExp) => screen.findByRole('button', { name })

async function login({ email, password }: { email: string; password: string }) {
  await userEvent.type(await screen.findByLabelText('E-mail'), email)
  await userEvent.type(screen.getByLabelText('Senha'), password)
  await userEvent.click(await button('Entrar'))
}

/** Abre o app no endereço, como quem digita a URL ou aperta F5. */
function openAt(path: string) {
  cleanup()
  window.history.replaceState(null, '', path)
  render(<App />)
}

/** Uma quarta-feira do ano que vem, para o teste não vencer com o tempo. */
function nextYearWednesday() {
  const date = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 2, 1, 12))
  while (date.getUTCDay() !== 3) date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

describe('login', () => {
  it('avisa quando a senha está errada', async () => {
    openAt('/')
    await login({ ...ANA, password: 'errada' })
    expect((await screen.findByRole('alert')).textContent).toMatch('E-mail ou senha incorretos')
  })

  it('cliente entra e vê a própria área', async () => {
    openAt('/')
    await login(ANA)
    await screen.findByText('Nenhuma mesa reservada')
    expect(window.location.pathname).toBe('/client')
    expect(screen.getByText('Ana Lima')).toBeTruthy()
  })

  it('a sessão continua depois de recarregar a página', async () => {
    openAt('/')
    await login(ANA)
    await screen.findByText('Nenhuma mesa reservada')

    openAt('/client')
    await screen.findByText('Nenhuma mesa reservada')
    expect(screen.queryByLabelText('Senha')).toBeNull()
    expect(fakeApi.requests).toContain('GET /api/auth/me')
  })

  it('sair encerra a sessão também na API', async () => {
    openAt('/')
    await login(ANA)
    await userEvent.click(await button('Sair'))
    await screen.findByLabelText('Senha')

    openAt('/client')
    await screen.findByLabelText('Senha')
    expect(window.location.pathname).toBe('/')
  })

  it('com a sessão vencida, volta ao login e explica por quê', async () => {
    openAt('/')
    await login(ANA)
    await screen.findByText('Nenhuma mesa reservada')

    fakeApi.expireSession()
    await userEvent.click(await button('Perfil'))
    await screen.findByText('Sua sessão expirou. Entre de novo para continuar.')
    expect(window.location.pathname).toBe('/')
  })
})

describe('rotas por papel', () => {
  it('sem login, o painel administrativo leva ao login', async () => {
    openAt('/admin')
    await screen.findByLabelText('Senha')
    expect(window.location.pathname).toBe('/')
    expect(screen.queryByText('Livro de reservas')).toBeNull()
  })

  it('cliente não abre o painel administrativo', async () => {
    openAt('/')
    await login(ANA)
    await screen.findByText('Nenhuma mesa reservada')

    openAt('/admin')
    await screen.findByText('Nenhuma mesa reservada')
    expect(window.location.pathname).toBe('/client')
    expect(screen.queryByText('Livro de reservas')).toBeNull()
  })

  it('administrador não abre a área do cliente', async () => {
    openAt('/')
    await login(ADMIN)
    await screen.findByText('Livro de reservas')

    openAt('/client/new-reservation')
    await screen.findByText('Livro de reservas')
    expect(window.location.pathname).toBe('/admin')
  })
})

describe('conta', () => {
  it('cadastro cria a conta na API e já entra', async () => {
    openAt('/register')
    await userEvent.type(await screen.findByLabelText('Nome completo'), 'Davi Rocha')
    await userEvent.type(screen.getByLabelText('E-mail'), 'davi@email.com')
    await userEvent.type(screen.getByLabelText('Telefone'), '(11) 98888-7777')
    await userEvent.type(screen.getByLabelText('CPF'), '529.982.247-25')
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-do-davi')
    await userEvent.type(screen.getByLabelText('Repita a senha'), 'senha-do-davi')
    await userEvent.click(await button('Criar conta'))

    await screen.findByText('Nenhuma mesa reservada')
    expect(screen.getByText('Davi Rocha')).toBeTruthy()
    expect(fakeApi.users.some(u => u.email === 'davi@email.com')).toBe(true)
  })

  it('cadastro com e-mail em uso mostra o motivo da API', async () => {
    openAt('/register')
    await userEvent.type(await screen.findByLabelText('Nome completo'), 'Outra Ana')
    await userEvent.type(screen.getByLabelText('E-mail'), ANA.email)
    await userEvent.type(screen.getByLabelText('Telefone'), '(11) 98888-7777')
    await userEvent.type(screen.getByLabelText('CPF'), '529.982.247-25')
    await userEvent.type(screen.getByLabelText('Senha'), 'outra-senha')
    await userEvent.type(screen.getByLabelText('Repita a senha'), 'outra-senha')
    await userEvent.click(await button('Criar conta'))

    expect((await screen.findByRole('alert')).textContent).toBe('Este e-mail já está em uso.')
  })

  it('o perfil vem da API, e o nome alterado aparece no cabeçalho', async () => {
    openAt('/')
    await login(ANA)
    await userEvent.click(await button('Perfil'))
    await screen.findByText('(11) 99001-2345')
    expect(screen.getByText('123.456.789-09')).toBeTruthy()

    await userEvent.click(await button('Editar perfil'))
    const name = await screen.findByLabelText('Nome completo')
    await userEvent.clear(name)
    await userEvent.type(name, 'Ana Lima Souza')
    await userEvent.click(await button('Salvar alterações'))

    await button('Editar perfil')
    expect(screen.getAllByText('Ana Lima Souza')).toHaveLength(2) // no perfil e no cabeçalho
    expect(fakeApi.users.find(u => u.email === ANA.email)?.nome).toBe('Ana Lima Souza')
  })

  it('excluir a conta apaga na API e volta ao login', async () => {
    openAt('/')
    await login(ANA)
    await userEvent.click(await button('Perfil'))
    await userEvent.click(await button('Excluir conta'))
    await userEvent.click(await button('Excluir conta'))

    await screen.findByLabelText('Senha')
    expect(fakeApi.users.some(u => u.email === ANA.email)).toBe(false)
    await login(ANA)
    expect((await screen.findByRole('alert')).textContent).toMatch('E-mail ou senha incorretos')
  })
})

describe('sem senhas no navegador', () => {
  it('nada da autenticação fica no localStorage', async () => {
    openAt('/')
    await login(ANA)
    await screen.findByText('Nenhuma mesa reservada')

    const stored = Object.keys(localStorage).map(key => `${key}=${localStorage.getItem(key)}`)
    expect(stored.length).toBeGreaterThan(0)
    for (const item of stored) {
      expect(item).not.toContain(ANA.password)
      expect(item).not.toMatch(/password|senha|token|sessao/i)
    }
  })

  it('apaga os clientes que versões antigas salvaram com senha', async () => {
    localStorage.setItem('nobre_clients', JSON.stringify([{ email: ANA.email, password: '123456' }]))
    openAt('/')
    await screen.findByLabelText('Senha')
    expect(localStorage.getItem('nobre_clients')).toBeNull()
  })
})

it('cliente reserva uma mesa e o administrador confirma', async () => {
  openAt('/')
  await login(ANA)

  await userEvent.click(await button('Reservar mesa'))
  fireEvent.change(await screen.findByLabelText('Data'), { target: { value: nextYearWednesday() } })
  await userEvent.click(screen.getByLabelText('20:30'))
  await userEvent.click(await button('Uma pessoa a mais'))
  await userEvent.click(await button('Reservar mesa'))

  await screen.findByText('Sua próxima reserva')
  expect(screen.getByText('Às 20:30, mesa para 3 pessoas')).toBeTruthy()
  expect(screen.getByText('A confirmar')).toBeTruthy()

  await userEvent.click(await button('Sair'))
  await login(ADMIN)
  await screen.findByText('Livro de reservas')
  await button(/^Confirmadas 1$/)

  // A lista segue a ordem das datas, então a reserva nova é a última.
  const confirmButtons = await screen.findAllByRole('button', { name: 'Confirmar' })
  await userEvent.click(confirmButtons[confirmButtons.length - 1])
  await button(/^Confirmadas 2$/)
})

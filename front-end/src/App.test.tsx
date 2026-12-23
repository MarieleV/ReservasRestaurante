import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { ADMIN, ANA, createFakeApi, VAGAS_POR_HORARIO } from './test/fakeApi'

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
    for (const item of stored) {
      expect(item).not.toContain(ANA.password)
      expect(item).not.toMatch(/password|senha|token|sessao/i)
    }
  })

  it('apaga os dados de exemplo que versões antigas salvaram, inclusive senhas', async () => {
    localStorage.setItem('nobre_clients', JSON.stringify([{ email: ANA.email, password: '123456' }]))
    localStorage.setItem('nobre_clientes_exemplo', '[]')
    localStorage.setItem('nobre_reservations', '[]')
    openAt('/')
    await screen.findByLabelText('Senha')
    expect(Object.keys(localStorage)).toEqual([])
  })
})

/** Muda de navegador: cada um tem a própria sessão na API, e todos veem os mesmos dados. */
function useBrowser(browser: { fetch: typeof fetch }) {
  vi.stubGlobal('fetch', browser.fetch)
}

async function chooseDate(label: string, date: string) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value: date } })
}

/** Abre o formulário de nova reserva já na data. */
async function startReservation(date: string) {
  await userEvent.click(await button('Reservar mesa'))
  await chooseDate('Data', date)
}

describe('reservas', () => {
  it('reserva criada pelo cliente aparece para o administrador em outro navegador', async () => {
    const day = nextYearWednesday()
    const adminBrowser = fakeApi.browser()

    useBrowser(adminBrowser)
    openAt('/')
    await login(ADMIN)
    await chooseDate('Dia', day)
    await screen.findByText('Nenhuma reserva neste dia com esses filtros.')

    useBrowser(fakeApi)
    openAt('/')
    await login(ANA)
    await startReservation(day)
    await userEvent.click(await screen.findByLabelText('20:30'))
    await userEvent.click(await button('Uma pessoa a mais'))
    await userEvent.click(await button('Reservar mesa'))
    await screen.findByText('Às 20:30, mesa para 3 pessoas')
    expect(screen.getByText('A confirmar')).toBeTruthy()

    // O administrador continua conectado no navegador dele.
    useBrowser(adminBrowser)
    openAt('/admin')
    await chooseDate('Dia', day)
    await screen.findByText('Ana Lima')
    await button(/^A confirmar 1$/)
    await userEvent.click(await button('Confirmar'))
    await button(/^Confirmadas 1$/)

    useBrowser(fakeApi)
    openAt('/client')
    await screen.findByText('Confirmada')
  })

  it('o livro de reservas se atualiza sozinho', async () => {
    const day = nextYearWednesday()
    // O relógio anda sozinho, e o teste ainda pode adiantá-lo.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    openAt('/')
    await login(ADMIN)
    await chooseDate('Dia', day)
    await screen.findByText('Nenhuma reserva neste dia com esses filtros.')

    fakeApi.addReservation({ clienteId: 2, data: day, horario: '13:00' })
    await vi.advanceTimersByTimeAsync(30_000)
    await screen.findByText('Ana Lima')
  })

  it('só oferece horários com vaga, e nenhum no fim de semana', async () => {
    const day = nextYearWednesday()
    const bruno = fakeApi.addClient('Bruno Reis', 'bruno@email.com')
    for (let i = 0; i < VAGAS_POR_HORARIO; i++)
      fakeApi.addReservation({ clienteId: bruno.id, data: day, horario: '20:30' })

    openAt('/')
    await login(ANA)
    await startReservation(day)
    await screen.findByLabelText('20:00')
    expect(screen.queryByLabelText('20:30')).toBeNull()

    const saturday = new Date(`${day}T12:00:00Z`)
    saturday.setUTCDate(saturday.getUTCDate() + 3)
    await chooseDate('Data', saturday.toISOString().slice(0, 10))
    await screen.findByText(/Não há horários para reservar nesse dia/)
  })

  it('ao editar, o horário da própria reserva continua na lista mesmo lotado', async () => {
    const day = nextYearWednesday()
    const bruno = fakeApi.addClient('Bruno Reis', 'bruno@email.com')
    const ana = fakeApi.addReservation({ clienteId: 2, data: day, horario: '20:30', pessoas: 2 })
    for (let i = 1; i < VAGAS_POR_HORARIO; i++)
      fakeApi.addReservation({ clienteId: bruno.id, data: day, horario: '20:30' })

    openAt('/')
    await login(ANA)
    await userEvent.click(await button('Editar'))
    const current = (await screen.findByLabelText('20:30')) as HTMLInputElement
    expect(current.checked).toBe(true)
    await userEvent.click(await button('Uma pessoa a mais'))
    await userEvent.click(await button('Salvar alterações'))

    await screen.findByText('Às 20:30, mesa para 3 pessoas')
    expect(fakeApi.reservations.find(r => r.id === ana.id)?.numeroPessoas).toBe(3)
  })

  it('mostra o motivo quando a API recusa a reserva', async () => {
    const day = nextYearWednesday()
    fakeApi.addReservation({ clienteId: 2, data: day, horario: '12:00' })

    openAt('/')
    await login(ANA)
    await startReservation(day)
    await userEvent.click(await screen.findByLabelText('20:30'))
    await userEvent.click(await button('Reservar mesa'))
    expect((await screen.findByRole('alert')).textContent).toBe('Você já tem uma reserva ativa nesse dia.')
  })

  it('outra conta no mesmo navegador não vê as reservas da anterior', async () => {
    fakeApi.addReservation({ clienteId: 2, data: nextYearWednesday(), horario: '20:30' })
    const bruno = fakeApi.addClient('Bruno Reis', 'bruno@email.com')

    openAt('/')
    await login(ANA)
    await screen.findByText('Sua próxima reserva')
    await userEvent.click(await button('Sair'))
    await login({ email: bruno.email, password: bruno.senha })

    await screen.findByText('Nenhuma mesa reservada')
    expect(screen.queryByText(/Às 20:30/)).toBeNull()
  })
})

describe('painel do administrador', () => {
  it('busca reservas pelo cliente e pagina o resultado', async () => {
    const day = nextYearWednesday()
    const bruno = fakeApi.addClient('Bruno Reis', 'bruno@email.com')
    for (let i = 0; i < 15; i++) fakeApi.addReservation({ clienteId: 2, data: day, horario: '12:00' })
    for (let i = 0; i < 10; i++) fakeApi.addReservation({ clienteId: bruno.id, data: day, horario: '19:00' })

    openAt('/')
    await login(ADMIN)
    await chooseDate('Dia', day)
    await screen.findByText('Página 1 de 2')
    await button(/^Todas 25$/)
    await userEvent.click(await button('Próxima'))
    await screen.findByText('Página 2 de 2')

    await userEvent.type(screen.getByLabelText('Cliente'), 'BRUNO@')
    await button(/^Todas 10$/)
    expect(screen.queryByText('Página 1 de 2')).toBeNull()
    expect(screen.queryByText('Ana Lima')).toBeNull()
    expect(screen.getAllByText('Bruno Reis')).toHaveLength(10)
  })

  it('busca clientes pelo CPF e exclui um cadastro', async () => {
    const bruno = fakeApi.addClient('Bruno Reis', 'bruno@email.com', '52998224725')
    fakeApi.addReservation({ clienteId: bruno.id, data: nextYearWednesday(), horario: '19:00' })

    openAt('/')
    await login(ADMIN)
    await userEvent.click(await button('Clientes'))
    await screen.findByText('2 clientes')
    await userEvent.type(screen.getByLabelText('Buscar cliente'), '529.982')
    await screen.findByText('1 cliente')
    expect(screen.queryByText('Ana Lima')).toBeNull()
    expect(screen.getByText('1 reserva ativa')).toBeTruthy()

    await userEvent.click(await button('Excluir Bruno Reis'))
    await userEvent.click(await button('Excluir'))
    await screen.findByText('Nenhum cliente encontrado.')
    expect(fakeApi.users.some(u => u.id === bruno.id)).toBe(false)
    expect(fakeApi.reservations).toHaveLength(0)
  })
})

/**
 * Uma API falsa, em memória, no lugar do `fetch`. Responde como a API de verdade nas rotas que o
 * front-end usa. Os dados ficam num servidor só; cada navegador tem a própria sessão, que faz o papel
 * do cookie e sobrevive a um novo render, como a um F5.
 */

interface FakeUser {
  id: number
  nome: string
  email: string
  cpf: string
  telefone: string | null
  senha: string
  papel: 'admin' | 'cliente'
  criadoEm: string
}

type Status = 'pendente' | 'confirmada' | 'cancelada'

interface FakeReservation {
  id: number
  /** O id do usuário cliente. */
  clienteId: number
  numeroPessoas: number
  dataHora: string
  status: Status
  observacoes: string | null
}

/** O corpo de POST e PUT /reservas. */
interface ReservationBody {
  dataHora?: string
  numeroPessoas?: number
  observacoes?: string
  status?: Status
}

export const ANA = { email: 'ana@email.com', password: 'senha-da-ana' }
export const ADMIN = { email: 'admin@nobre.com', password: 'senha-do-admin' }

const HORARIOS = ['12:00', '12:30', '13:00', '13:30', '14:00', '14:30'].concat([
  '19:00',
  '19:30',
  '20:00',
  '20:30',
  '21:00',
  '21:30',
  '22:00',
])
export const VAGAS_POR_HORARIO = 15

/** "2027-03-10" e "20:30" em São Paulo, que não tem horário de verão, para o instante em UTC. */
export const instante = (data: string, horario: string) => new Date(`${data}T${horario}:00-03:00`).toISOString()
const diaDe = (dataHora: string) => new Date(Date.parse(dataHora) - 3 * 3600_000).toISOString().slice(0, 10)
const hojeEmSaoPaulo = () => diaDe(new Date().toISOString())
const fimDeSemana = (data: string) => [0, 6].includes(new Date(`${data}T12:00:00Z`).getUTCDay())

export function createFakeApi() {
  let nextUserId = 3
  let nextReservationId = 1
  const users: FakeUser[] = [
    {
      id: 1,
      nome: 'Equipe Nobre',
      email: ADMIN.email,
      cpf: '',
      telefone: null,
      senha: ADMIN.password,
      papel: 'admin',
      criadoEm: '2026-01-05T12:00:00.000Z',
    },
    {
      id: 2,
      nome: 'Ana Lima',
      email: ANA.email,
      cpf: '12345678909',
      telefone: '11990012345',
      senha: ANA.password,
      papel: 'cliente',
      criadoEm: '2026-02-10T12:00:00.000Z',
    },
  ]
  const reservations: FakeReservation[] = []
  const requests: string[] = []
  /** A rede caiu: nenhum pedido chega à API. */
  const network = { offline: false, failures: [] as string[] }

  const conflict = (message: string, campo?: string) =>
    json(409, campo ? { message, campos: [{ campo, mensagem: message }] } : { message })

  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
  const empty = () => new Response(null, { status: 204 })
  const notFound = (message: string) => json(404, { message })
  const account = (u: FakeUser) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel })

  const ativas = (r: FakeReservation) => r.status !== 'cancelada'
  const ocupadas = (dataHora: string, exceto?: number) =>
    reservations.filter(r => ativas(r) && r.dataHora === dataHora && r.id !== exceto).length

  function page<T>(items: T[], params: URLSearchParams) {
    const pagina = Number(params.get('pagina') ?? 1)
    const porPagina = Number(params.get('porPagina') ?? 20)
    const itens = items.slice((pagina - 1) * porPagina, pagina * porPagina)
    return { itens, total: items.length, pagina, porPagina }
  }

  const contem = (texto: string, busca: string) => texto.toLowerCase().includes(busca.toLowerCase())

  function addClient(nome: string, email: string, cpf = '52998224725') {
    const user: FakeUser = {
      id: nextUserId++,
      nome,
      email,
      cpf,
      telefone: '11988887777',
      senha: 'uma-senha',
      papel: 'cliente',
      criadoEm: new Date().toISOString(),
    }
    users.push(user)
    return user
  }

  function addReservation(r: { clienteId: number; data: string; horario: string; status?: Status; pessoas?: number }) {
    const reservation: FakeReservation = {
      id: nextReservationId++,
      clienteId: r.clienteId,
      numeroPessoas: r.pessoas ?? 2,
      dataHora: instante(r.data, r.horario),
      status: r.status ?? 'pendente',
      observacoes: null,
    }
    reservations.push(reservation)
    return reservation
  }

  /** Mesma regra da API: um horário cheio, ou outra reserva ativa do cliente no dia, impedem a reserva. */
  function conflito(clienteId: number, dataHora: string, exceto?: number) {
    if (!HORARIOS.some(h => instante(diaDe(dataHora), h) === dataHora) || fimDeSemana(diaDe(dataHora)))
      return 'Escolha um dos horários de atendimento.'
    if (ocupadas(dataHora, exceto) >= VAGAS_POR_HORARIO) return 'Este horário está lotado. Escolha outro.'
    const mesmoDia = reservations.some(
      r => ativas(r) && r.clienteId === clienteId && r.id !== exceto && diaDe(r.dataHora) === diaDe(dataHora),
    )
    return mesmoDia ? 'Você já tem uma reserva ativa nesse dia.' : null
  }

  function reservationRoutes(
    me: FakeUser,
    path: string,
    params: URLSearchParams,
    method: string,
    body: ReservationBody,
  ) {
    const admin = me.papel === 'admin'

    if (path === '/api/reservas/disponibilidade') {
      const data = params.get('data') ?? ''
      const aberto = !fimDeSemana(data) && data >= hojeEmSaoPaulo()
      const horarios = aberto
        ? HORARIOS.map(horario => {
            const dataHora = instante(data, horario)
            return { horario, dataHora, vagas: VAGAS_POR_HORARIO - ocupadas(dataHora) }
          })
        : []
      return json(200, { data, horarios })
    }

    if (path === '/api/reservas' && method === 'GET') {
      const busca = params.get('busca')?.trim()
      const lista = reservations
        .filter(r => admin || r.clienteId === me.id)
        .filter(r => !params.get('data') || diaDe(r.dataHora) === params.get('data'))
        .filter(r => !params.get('status') || r.status === params.get('status'))
        .map(r => ({ r, cliente: users.find(u => u.id === r.clienteId)! }))
        .filter(({ cliente }) => !busca || contem(cliente.nome, busca) || contem(cliente.email, busca))
        .sort((a, b) => a.r.dataHora.localeCompare(b.r.dataHora) || a.r.id - b.r.id)
        .map(({ r, cliente }) => ({
          id: r.id,
          numeroPessoas: r.numeroPessoas,
          dataHora: r.dataHora,
          status: r.status,
          observacoes: r.observacoes,
          nomeCliente: cliente.nome,
        }))
      return json(200, page(lista, params))
    }

    if (path === '/api/reservas' && method === 'POST') {
      if (admin) return json(403, { message: 'Só clientes podem fazer reservas.' })
      const dataHora = body.dataHora ?? ''
      const erro = conflito(me.id, dataHora)
      if (erro) return conflict(erro, 'dataHora')
      const nova = addReservation({ clienteId: me.id, data: diaDe(dataHora), horario: '00:00' })
      Object.assign(nova, {
        dataHora,
        numeroPessoas: body.numeroPessoas,
        observacoes: body.observacoes || null,
      })
      return json(201, { id: nova.id })
    }

    const match = /^\/api\/reservas\/(\d+)$/.exec(path)
    const reservation = match && reservations.find(r => r.id === Number(match[1]) && (admin || r.clienteId === me.id))
    if (!reservation) return null
    if (method === 'DELETE') {
      reservation.status = 'cancelada'
      return empty()
    }
    if (method === 'PUT') {
      if (body.status === 'confirmada' && !admin) return json(403, { message: 'Só a equipe confirma reservas.' })
      if (body.dataHora) {
        const erro = conflito(reservation.clienteId, body.dataHora, reservation.id)
        if (erro) return conflict(erro, 'dataHora')
      }
      Object.assign(reservation, body)
      return empty()
    }
    return null
  }

  function clientRoutes(me: FakeUser, path: string, params: URLSearchParams, method: string) {
    if (me.papel !== 'admin') return json(403, { message: 'Acesso restrito à equipe.' })
    if (path === '/api/clientes' && method === 'GET') {
      const busca = params.get('busca')?.trim() ?? ''
      const numeros = busca.replace(/\D/g, '')
      const lista = users
        .filter(u => u.papel === 'cliente')
        .filter(u => !busca || contem(u.nome, busca) || contem(u.email, busca) || (numeros && u.cpf.includes(numeros)))
        .sort((a, b) => a.nome.localeCompare(b.nome) || a.id - b.id)
        .map(u => ({
          id: u.id,
          nome: u.nome,
          email: u.email,
          cpf: u.cpf,
          telefone: u.telefone,
          criadoEm: u.criadoEm,
          reservasAtivas: reservations.filter(r => r.clienteId === u.id && ativas(r)).length,
        }))
      return json(200, page(lista, params))
    }
    const match = /^\/api\/clientes\/(\d+)$/.exec(path)
    const cliente = match && users.find(u => u.id === Number(match[1]) && u.papel === 'cliente')
    if (cliente && method === 'DELETE') {
      removeUser(cliente)
      return empty()
    }
    return notFound('Cliente não encontrado.')
  }

  function removeUser(user: FakeUser) {
    users.splice(users.indexOf(user), 1)
    for (let i = reservations.length - 1; i >= 0; i--)
      if (reservations[i].clienteId === user.id) reservations.splice(i, 1)
  }

  /** Um navegador: a sessão dele é só dele, os dados são de todos. */
  function browser() {
    let session: number | null = null

    async function fetch(input: RequestInfo | URL, init: RequestInit = {}) {
      const url = new URL(String(input), 'http://localhost')
      const path = url.pathname
      const method = init.method ?? 'GET'
      const body = init.body ? JSON.parse(String(init.body)) : undefined
      requests.push(`${method} ${path}${url.search}`)
      if (network.offline) throw new TypeError('Failed to fetch')
      // Uma falha interna da API, uma vez, no pedido que começa assim.
      const failure = network.failures.findIndex(prefix => `${method} ${path}`.startsWith(prefix))
      if (failure >= 0) {
        network.failures.splice(failure, 1)
        return json(500, { message: 'Erro interno. Tente novamente mais tarde.' })
      }

      if (path === '/api/auth/login' && method === 'POST') {
        const user = users.find(u => u.email === body.email.toLowerCase() && u.senha === body.senha)
        if (!user) return json(401, { message: 'E-mail ou senha incorretos.' })
        session = user.id
        return json(200, account(user))
      }
      if (path === '/api/auth/logout' && method === 'POST') {
        session = null
        return empty()
      }
      if (path === '/api/clientes' && method === 'POST') {
        if (users.some(u => u.email === body.email.toLowerCase()))
          return conflict('Este e-mail já está em uso.', 'email')
        if (users.some(u => u.cpf === body.cpf.replace(/\D/g, ''))) return conflict('Este CPF já está em uso.', 'cpf')
        const user = addClient(body.nome, body.email.toLowerCase(), body.cpf.replace(/\D/g, ''))
        Object.assign(user, { telefone: body.telefone.replace(/\D/g, ''), senha: body.senha })
        return json(201, { id: user.id })
      }

      const me = users.find(u => u.id === session)
      if (!me) return json(401, { message: 'Sessão inválida ou expirada. Faça login novamente.' })
      if (path === '/api/auth/me') return json(200, account(me))

      if (path.startsWith('/api/reservas'))
        return reservationRoutes(me, path, url.searchParams, method, body) ?? notFound('Reserva não encontrada.')
      if (path.startsWith('/api/clientes')) return clientRoutes(me, path, url.searchParams, method)

      const own = path === `/api/usuarios/${me.id}`
      if (own && method === 'GET')
        return json(200, { id: me.id, nome: me.nome, email: me.email, cpf: me.cpf, telefone: me.telefone })
      if (own && method === 'PUT') {
        Object.assign(me, { nome: body.nome.trim(), telefone: body.telefone?.replace(/\D/g, '') ?? null })
        return empty()
      }
      if (own && method === 'DELETE') {
        removeUser(me)
        return empty()
      }
      return notFound('Usuário não encontrado.')
    }

    return {
      fetch,
      /** A sessão vence no servidor, como depois de uma hora. */
      expireSession: () => {
        session = null
      },
    }
  }

  const first = browser()
  return {
    ...first,
    browser,
    requests,
    users,
    reservations,
    addClient,
    addReservation,
    /** Liga ou desliga a rede. */
    setOffline: (offline: boolean) => {
      network.offline = offline
    },
    /** O próximo pedido que começa com `prefix`, como "POST /api/reservas", recebe um erro 500. */
    failNext: (prefix: string) => {
      network.failures.push(prefix)
    },
  }
}

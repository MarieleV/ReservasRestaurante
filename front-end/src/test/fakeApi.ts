/**
 * Uma API falsa, em memória, no lugar do `fetch`. Responde como a API de verdade nas rotas que o
 * front-end usa, com uma sessão que faz o papel do cookie: sobrevive a um novo render, como a um F5.
 */

interface FakeUser {
  id: number
  nome: string
  email: string
  cpf: string
  telefone: string | null
  senha: string
  papel: 'admin' | 'cliente'
}

export const ANA = { email: 'ana@email.com', password: 'senha-da-ana' }
export const ADMIN = { email: 'admin@nobre.com', password: 'senha-do-admin' }

export function createFakeApi() {
  let nextId = 3
  const users: FakeUser[] = [
    { id: 1, nome: 'Equipe Nobre', email: ADMIN.email, cpf: '', telefone: null, senha: ADMIN.password, papel: 'admin' },
    {
      id: 2,
      nome: 'Ana Lima',
      email: ANA.email,
      cpf: '12345678909',
      telefone: '11990012345',
      senha: ANA.password,
      papel: 'cliente',
    },
  ]
  /** Quem o "cookie" identifica. */
  let session: number | null = null
  const requests: string[] = []

  const json = (status: number, data: unknown) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
  const empty = () => new Response(null, { status: 204 })
  const account = (u: FakeUser) => ({ id: u.id, nome: u.nome, email: u.email, papel: u.papel })

  async function fetch(input: RequestInfo | URL, init: RequestInit = {}) {
    const url = String(input)
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    requests.push(`${method} ${url}`)

    if (url === '/api/auth/login' && method === 'POST') {
      const user = users.find(u => u.email === body.email.toLowerCase() && u.senha === body.senha)
      if (!user) return json(401, { message: 'E-mail ou senha incorretos.' })
      session = user.id
      return json(200, account(user))
    }
    if (url === '/api/auth/logout' && method === 'POST') {
      session = null
      return empty()
    }
    if (url === '/api/clientes' && method === 'POST') {
      if (users.some(u => u.email === body.email.toLowerCase()))
        return json(409, { message: 'Este e-mail já está em uso.' })
      const id = nextId++
      users.push({
        id,
        nome: body.nome,
        email: body.email.toLowerCase(),
        cpf: body.cpf.replace(/\D/g, ''),
        telefone: body.telefone.replace(/\D/g, ''),
        senha: body.senha,
        papel: 'cliente',
      })
      return json(201, { id })
    }

    const me = users.find(u => u.id === session)
    if (!me) return json(401, { message: 'Sessão inválida ou expirada. Faça login novamente.' })
    if (url === '/api/auth/me') return json(200, account(me))

    const own = url === `/api/usuarios/${me.id}`
    if (own && method === 'GET')
      return json(200, { id: me.id, nome: me.nome, email: me.email, cpf: me.cpf, telefone: me.telefone })
    if (own && method === 'PUT') {
      Object.assign(me, { nome: body.nome.trim(), telefone: body.telefone?.replace(/\D/g, '') ?? null })
      return empty()
    }
    if (own && method === 'DELETE') {
      users.splice(users.indexOf(me), 1)
      return empty()
    }
    return json(404, { message: 'Usuário não encontrado.' })
  }

  return {
    fetch,
    requests,
    users,
    /** A sessão vence no servidor, como depois de uma hora. */
    expireSession: () => {
      session = null
    },
  }
}

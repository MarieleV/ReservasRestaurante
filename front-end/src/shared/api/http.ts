/**
 * Cliente HTTP da API. A sessão vai num cookie HttpOnly que o navegador envia sozinho: o JavaScript
 * da página nunca vê o token, e nada da autenticação fica no localStorage.
 *
 * Em desenvolvimento, o Vite repassa /api para a API (vite.config.ts). Assim a página e a API ficam
 * na mesma origem, e o cookie SameSite=Strict acompanha as requisições.
 */

/** Campo recusado pela validação da API e o motivo. */
export interface InvalidField {
  campo: string
  mensagem: string
}

export class ApiError extends Error {
  readonly status: number
  readonly fields: InvalidField[]

  constructor(status: number, message: string, fields: InvalidField[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

const OFFLINE = 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.'
const UNEXPECTED = 'Algo deu errado. Tente de novo em instantes.'

let onSessionExpired: (() => void) | null = null

/** Chamado quando a API recusa a sessão, para a interface voltar ao login. */
export function whenSessionExpires(action: (() => void) | null) {
  onSessionExpired = action
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
}

export async function api<T = void>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, OFFLINE)
  }

  if (response.status === 204) return undefined as T
  const data: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const { message, campos } = (data ?? {}) as { message?: string; campos?: InvalidField[] }
    // No login, 401 é senha errada, não sessão vencida.
    if (response.status === 401 && path !== '/auth/login') onSessionExpired?.()
    throw new ApiError(response.status, message ?? UNEXPECTED, campos)
  }
  return data as T
}

/** O que mostrar à pessoa: o motivo de cada campo recusado, ou a mensagem geral. */
export function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return UNEXPECTED
  return error.fields.length > 0 ? error.fields.map(f => f.mensagem).join(' ') : error.message
}

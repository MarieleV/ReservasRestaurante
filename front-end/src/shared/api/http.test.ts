import { describe, expect, it, vi } from 'vitest'
import { api, ApiError, errorMessage, errorsByField } from './http'

/** Responde a todo pedido com o mesmo status e corpo. */
function respond(status: number, body?: unknown) {
  vi.stubGlobal('fetch', async () =>
    body === undefined ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  )
}

const failure = (request: Promise<unknown>) =>
  request.then(
    () => null,
    (error: unknown) => error,
  )

describe('mensagens de falha', () => {
  it('sem rede, pede para conferir a conexão', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(errorMessage(await failure(api('/reservas')))).toMatch('Confira a conexão')
  })

  it.each([502, 503, 504])('com %i sem corpo, diz que o servidor está fora do ar', async status => {
    respond(status)
    expect(errorMessage(await failure(api('/reservas')))).toBe(
      'O servidor está fora do ar no momento. Tente de novo em instantes.',
    )
  })

  it('usa a mensagem da API quando ela responde', async () => {
    respond(500, { message: 'Erro interno. Tente novamente mais tarde.' })
    expect(errorMessage(await failure(api('/reservas')))).toBe('Erro interno. Tente novamente mais tarde.')
  })

  it('sem mensagem e sem ser do proxy, cai na mensagem genérica', async () => {
    respond(500)
    expect(errorMessage(await failure(api('/reservas')))).toBe('Algo deu errado. Tente de novo em instantes.')
  })
})

describe('errorsByField', () => {
  it('leva cada motivo ao seu campo e o resto à mensagem geral', () => {
    const error = new ApiError(400, 'Há dados inválidos na requisição.', [
      { campo: 'email', mensagem: 'Informe um e-mail válido.' },
      { campo: 'email', mensagem: 'Use até 255 caracteres.' },
      { campo: 'papel', mensagem: 'Campo não permitido.' },
    ])
    expect(errorsByField(error, { email: 'email' })).toEqual({
      fields: { email: 'Informe um e-mail válido.' },
      general: 'Campo não permitido.',
    })
  })

  it('sem campos, tudo vai para a mensagem geral', () => {
    expect(errorsByField(new ApiError(409, 'Esta reserva foi cancelada.'), { email: 'email' })).toEqual({
      fields: {},
      general: 'Esta reserva foi cancelada.',
    })
  })
})

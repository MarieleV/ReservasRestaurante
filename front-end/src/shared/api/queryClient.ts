import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './http'

/** Erros 4xx são respostas definitivas da API, como sessão vencida ou dado inválido: tentar de novo não muda nada. */
const isFinal = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) => !isFinal(error) && failures < 2,
        // Por alguns segundos, voltar a uma tela não pede os dados de novo.
        staleTime: 10_000,
      },
      mutations: { retry: false },
    },
  })
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { reservationKeys } from '@/modules/reservation/api'
import { api } from '@/shared/api/http'
import { queryString, toPage, type ApiPage } from '@/shared/api/page'
import type { Client } from '@/shared/types'

/** O cliente como a API devolve em GET /clientes. */
interface ApiClient {
  id: number
  nome: string
  email: string
  cpf: string
  telefone: string | null
  criadoEm: string
  reservasAtivas: number
}

const toClient = (c: ApiClient): Client => ({
  id: c.id,
  name: c.nome,
  email: c.email,
  cpf: c.cpf,
  phone: c.telefone ?? '',
  createdAt: c.criadoEm,
  activeReservations: c.reservasAtivas,
})

export interface ClientFilter {
  page: number
  perPage: number
  /** Nome, e-mail ou números do CPF. */
  search: string
}

const clientKeys = {
  all: ['clientes'] as const,
  list: (filter: ClientFilter) => ['clientes', filter] as const,
}

export function useClients(filter: ClientFilter) {
  return useQuery({
    queryKey: clientKeys.list(filter),
    queryFn: async () =>
      toPage(
        await api<ApiPage<ApiClient>>(
          `/clientes${queryString({ pagina: filter.page, porPagina: filter.perPage, busca: filter.search })}`,
        ),
        toClient,
      ),
    placeholderData: keepPreviousData,
  })
}

/** Excluir o cliente apaga também as reservas dele, então as listas de reservas são pedidas de novo. */
export function useDeleteClient() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api(`/clientes/${id}`, { method: 'DELETE' }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: clientKeys.all }),
        queryClient.invalidateQueries({ queryKey: reservationKeys.all }),
      ]),
  })
}

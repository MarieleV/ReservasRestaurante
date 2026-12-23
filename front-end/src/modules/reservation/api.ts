import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/http'
import { queryString, toPage, type ApiPage } from '@/shared/api/page'
import type { Reservation, ReservationStatus } from '@/shared/types'
import { restaurantDateTime } from '@/shared/utils'

type ApiStatus = 'pendente' | 'confirmada' | 'cancelada'

/** A reserva como a API devolve em GET /reservas. */
interface ApiReservation {
  id: number
  numeroPessoas: number
  dataHora: string
  status: ApiStatus
  observacoes: string | null
  nomeCliente: string
}

const FROM_API: Record<ApiStatus, ReservationStatus> = {
  pendente: 'pending',
  confirmada: 'confirmed',
  cancelada: 'cancelled',
}
const TO_API: Record<ReservationStatus, ApiStatus> = {
  pending: 'pendente',
  confirmed: 'confirmada',
  cancelled: 'cancelada',
}

const toReservation = (r: ApiReservation): Reservation => ({
  id: r.id,
  clientName: r.nomeCliente,
  ...restaurantDateTime(r.dataHora),
  guests: r.numeroPessoas,
  status: FROM_API[r.status],
  notes: r.observacoes ?? '',
})

export interface ReservationFilter {
  page?: number
  perPage?: number
  /** AAAA-MM-DD */
  date?: string
  status?: ReservationStatus
  /** Nome ou e-mail de quem reservou. */
  search?: string
}

const fetchReservations = async ({ page, perPage, date, status, search }: ReservationFilter) =>
  toPage(
    await api<ApiPage<ApiReservation>>(
      `/reservas${queryString({ pagina: page, porPagina: perPage, data: date, status: status && TO_API[status], busca: search })}`,
    ),
    toReservation,
  )

export const reservationKeys = {
  all: ['reservas'] as const,
  list: (filter: ReservationFilter) => ['reservas', 'lista', filter] as const,
  mine: ['reservas', 'minhas'] as const,
  availability: (date: string) => ['reservas', 'disponibilidade', date] as const,
}

/** Uma página do livro de reservas. Atualiza sozinha a cada 30 s, para o salão ver as reservas novas. */
export function useReservations(filter: ReservationFilter) {
  return useQuery({
    queryKey: reservationKeys.list(filter),
    queryFn: () => fetchReservations(filter),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  })
}

/** Quantas reservas cada situação tem com os demais filtros: só o total, numa página de um item. */
export function useReservationCount(filter: Omit<ReservationFilter, 'page' | 'perPage'>) {
  return useQuery({
    queryKey: reservationKeys.list({ ...filter, perPage: 1 }),
    queryFn: () => fetchReservations({ ...filter, perPage: 1 }),
    select: page => page.total,
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  })
}

/** Todas as reservas de quem está conectado. A API já devolve só as do próprio cliente. */
export function useMyReservations() {
  return useQuery({
    queryKey: reservationKeys.mine,
    queryFn: async () => {
      const all: Reservation[] = []
      for (let page = 1; ; page++) {
        const result = await fetchReservations({ page, perPage: 100 })
        all.push(...result.items)
        if (all.length >= result.total || result.items.length === 0) return all
      }
    },
  })
}

/** Um horário de atendimento do dia, com as vagas. `instant` é o que a API espera ao reservar. */
export interface Slot {
  time: string
  instant: string
  available: number
}

/** Os horários em que ainda dá para reservar no dia. Vazio em fins de semana e dias que já passaram. */
export function useAvailability(date: string) {
  return useQuery({
    queryKey: reservationKeys.availability(date),
    queryFn: async () => {
      const { horarios } = await api<{ horarios: { horario: string; dataHora: string; vagas: number }[] }>(
        `/reservas/disponibilidade${queryString({ data: date })}`,
      )
      return horarios.map((h): Slot => ({ time: h.horario, instant: h.dataHora, available: h.vagas }))
    },
    enabled: Boolean(date),
  })
}

export interface ReservationChange {
  guests: number
  notes: string
  /** O instante do horário escolhido, como a disponibilidade devolve. */
  instant: string
}

/** Criar, alterar, confirmar ou cancelar. Depois, as listas, as vagas e as contagens são pedidas de novo. */
function useReservationMutation<V>(request: (variables: V) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: request,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: reservationKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['clientes'] }),
      ]),
  })
}

const body = ({ guests, notes, instant }: ReservationChange) => ({
  numeroPessoas: guests,
  observacoes: notes,
  dataHora: instant,
})

export const useCreateReservation = () =>
  useReservationMutation((change: ReservationChange) =>
    api<{ id: number }>('/reservas', { method: 'POST', body: body(change) }),
  )

export const useEditReservation = () =>
  useReservationMutation(({ id, change }: { id: number; change: ReservationChange }) =>
    api(`/reservas/${id}`, { method: 'PUT', body: body(change) }),
  )

export const useConfirmReservation = () =>
  useReservationMutation((id: number) => api(`/reservas/${id}`, { method: 'PUT', body: { status: 'confirmada' } }))

/** A reserva fica cancelada, com o histórico; não é apagada. */
export const useCancelReservation = () =>
  useReservationMutation((id: number) => api(`/reservas/${id}`, { method: 'DELETE' }))

import { MAX_PER_SLOT } from '@/shared/constants'
import type { ActionError, Reservation, ReservationInput } from '@/shared/types'

/** Valida criação e edição. Na edição, `editingId` evita comparar a reserva com ela mesma. */
export function validateReservation(
  reservations: Reservation[],
  clientId: string,
  data: ReservationInput,
  editingId?: string,
): ActionError {
  const sameDay = reservations.filter(
    r => r.date === data.date && r.status !== 'cancelled' && r.id !== editingId,
  )
  if (sameDay.some(r => r.clientId === clientId)) return 'Você já possui uma reserva para esta data.'
  if (sameDay.filter(r => r.time === data.time).length >= MAX_PER_SLOT) return 'Não há mesas disponíveis neste horário.'
  return null
}

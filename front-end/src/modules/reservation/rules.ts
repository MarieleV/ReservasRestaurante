import { MAX_PER_SLOT } from '@/shared/constants'
import type { ActionError, Reservation, ReservationInput } from '@/shared/types'

/** Valida criação e edição. Na edição, `editingId` evita comparar a reserva com ela mesma. */
export function validateReservation(
  reservations: Reservation[],
  clientId: string,
  data: ReservationInput,
  editingId?: string,
): ActionError {
  const weekday = new Date(data.date + 'T12:00:00').getDay()
  if (weekday === 0 || weekday === 6) return 'O restaurante abre de segunda a sexta. Escolha outra data.'

  const sameDay = reservations.filter(
    r => r.date === data.date && r.status !== 'cancelled' && r.id !== editingId,
  )
  if (sameDay.some(r => r.clientId === clientId)) return 'Você já tem uma reserva nesta data. Edite a reserva existente ou escolha outro dia.'
  if (sameDay.filter(r => r.time === data.time).length >= MAX_PER_SLOT) return 'Este horário está lotado. Escolha outro horário.'
  return null
}

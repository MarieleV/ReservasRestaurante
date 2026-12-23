import { Button } from '@/shared/components/ui'
import type { Reservation } from '@/shared/types'

export interface ReservationActionsProps {
  reservation: Reservation
  onEdit: () => void
  onCancel: () => void
  /** Um cancelamento a caminho da API. */
  busy?: boolean
}

/** Depois de confirmada, a reserva só pode ser cancelada. */
export function ReservationActions({ reservation, onEdit, onCancel, busy = false }: ReservationActionsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {reservation.status === 'pending' && (
        <Button size="sm" variant="secondary" disabled={busy} onClick={onEdit}>
          Editar
        </Button>
      )}
      <Button size="sm" variant="quiet" disabled={busy} onClick={onCancel}>
        Cancelar reserva
      </Button>
    </div>
  )
}

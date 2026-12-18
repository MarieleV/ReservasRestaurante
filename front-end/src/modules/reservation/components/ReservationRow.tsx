import type { ReactNode } from 'react'
import { StatusBadge } from '@/shared/components/ui'
import type { Reservation } from '@/shared/types'
import { formatLongDate, plural } from '@/shared/utils'

/** Linha de lista. As ações são opcionais: o histórico é só de leitura. */
export function ReservationRow({ reservation: r, children }: { reservation: Reservation; children?: ReactNode }) {
  return (
    <li className="py-5 flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="flex-1 basis-52 min-w-0">
        <p className="text-lg font-semibold">{formatLongDate(r.date)}</p>
        <p className="text-ink/80">
          Às {r.time}, {plural(r.guests, 'pessoa', 'pessoas')}
        </p>
        {r.notes && <p className="text-ink/80 wrap-anywhere">{r.notes}</p>}
      </div>
      <StatusBadge status={r.status} />
      {children}
    </li>
  )
}

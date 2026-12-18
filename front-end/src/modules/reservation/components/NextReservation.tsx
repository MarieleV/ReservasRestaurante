import { TableSetting } from '@/shared/components/TableSetting'
import { StatusBadge } from '@/shared/components/ui'
import { formatLongDate, plural } from '@/shared/utils'
import { ReservationActions, type ReservationActionsProps } from './ReservationActions'

/** A próxima visita, em destaque, com a mesa posta para o número de pessoas. */
export function NextReservation(props: ReservationActionsProps) {
  const r = props.reservation
  return (
    <section className="bg-white rounded-3xl overflow-hidden grid md:grid-cols-[1fr_20rem] lg:grid-cols-[1fr_24rem]">
      <div className="p-6 sm:p-9 flex flex-col items-start">
        <StatusBadge status={r.status} />
        <h2 className="mt-4 text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.05] text-balance">
          {formatLongDate(r.date)}
        </h2>
        <p className="mt-3 text-xl sm:text-2xl font-medium">
          Às {r.time}, mesa para {plural(r.guests, 'pessoa', 'pessoas')}
        </p>
        {r.notes && <p className="mt-3 max-w-prose text-ink/80 wrap-anywhere">{r.notes}</p>}
        {r.status === 'pending' && <p className="mt-3 text-ink/80">O restaurante ainda vai confirmar esta reserva.</p>}
        <div className="mt-8">
          <ReservationActions {...props} />
        </div>
      </div>
      <div className="bg-caramel p-5 grid place-items-center order-first md:order-none">
        <TableSetting guests={r.guests} className="shared-table size-44 md:size-72" />
      </div>
    </section>
  )
}

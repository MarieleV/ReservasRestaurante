import { useState } from 'react'
import {
  useCancelReservation,
  useConfirmReservation,
  useReservationCount,
  useReservations,
} from '@/modules/reservation/api'
import { errorMessage } from '@/shared/api/http'
import { ErrorMessage, inputCls } from '@/shared/components/form'
import { afterSuccess, ListStatus, Pagination, SearchBox, useDebounced } from '@/shared/components/listing'
import { useToast } from '@/shared/components/toastContext'
import { Button, StatusBadge } from '@/shared/components/ui'
import type { Reservation, ReservationStatus } from '@/shared/types'
import { formatLongDate, plural, todayStr } from '@/shared/utils'

type StatusFilter = 'all' | ReservationStatus

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'A confirmar' },
  { id: 'confirmed', label: 'Confirmadas' },
  { id: 'cancelled', label: 'Canceladas' },
]

const PER_PAGE = 20

const statusOf = (filter: StatusFilter) => (filter === 'all' ? undefined : filter)

/** Livro de reservas: um bloco por dia, em ordem de horário. Abre no dia de hoje. */
export function ReservationsPanel() {
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [date, setDate] = useState(todayStr)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const settledSearch = useDebounced(search.trim())

  const common = { date: date || undefined, search: settledSearch || undefined }
  const list = useReservations({ ...common, status: statusOf(filter), page, perPage: PER_PAGE })
  const reservations = list.data?.items ?? []
  const days = [...new Set(reservations.map(r => r.date))]

  // Mudar um filtro volta para a primeira página.
  const refine =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setPage(1)
    }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-5">Livro de reservas</h1>

      <div className="flex flex-wrap items-end gap-4 mb-5">
        <label className="block basis-52">
          <span className="block font-medium mb-1.5">Dia</span>
          <input type="date" className={inputCls} value={date} onChange={e => refine(setDate)(e.target.value)} />
        </label>
        <SearchBox label="Cliente" placeholder="Nome ou e-mail" value={search} onChange={refine(setSearch)} />
        {date && (
          <Button variant="secondary" onClick={() => refine(setDate)('')}>
            Todos os dias
          </Button>
        )}
      </div>

      <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2 mb-9">
        {FILTERS.map(f => (
          <StatusFilterButton
            key={f.id}
            label={f.label}
            pressed={filter === f.id}
            filter={{ ...common, status: statusOf(f.id) }}
            onClick={() => refine(setFilter)(f.id)}
          />
        ))}
      </div>

      <ListStatus pending={list.isPending} error={list.error} onRetry={() => void list.refetch()} what="as reservas" />
      {list.isSuccess && days.length === 0 && (
        <p className="text-lg">Nenhuma reserva {date ? 'neste dia' : 'encontrada'} com esses filtros.</p>
      )}

      <div className="space-y-10">
        {days.map(day => (
          <DaySection key={day} day={day} reservations={reservations.filter(r => r.date === day)} />
        ))}
      </div>

      {list.data && <Pagination page={list.data} onChange={setPage} />}
    </>
  )
}

interface StatusFilterButtonProps {
  label: string
  pressed: boolean
  filter: Parameters<typeof useReservationCount>[0]
  onClick: () => void
}

function StatusFilterButton({ label, pressed, filter, onClick }: StatusFilterButtonProps) {
  const count = useReservationCount(filter)
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-11 px-4 rounded-lg border font-medium transition-colors ${pressed ? 'bg-ink text-white border-ink' : 'border-ink/40 hover:border-ink'}`}
    >
      {label} <span className="font-bold ml-1">{count.data ?? '…'}</span>
    </button>
  )
}

/** As pessoas esperadas contam só as reservas desta página do dia. */
function DaySection({ day, reservations }: { day: string; reservations: Reservation[] }) {
  const expected = reservations.filter(r => r.status !== 'cancelled').reduce((sum, r) => sum + r.guests, 0)

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-b-2 border-ink pb-2">
        <h2 className="text-2xl font-bold">{formatLongDate(day)}</h2>
        {expected > 0 && <p className="text-ink/80">{plural(expected, 'pessoa', 'pessoas')} no dia</p>}
      </div>
      <ul className="divide-y divide-ink/15">
        {reservations.map(r => (
          <ReservationItem key={r.id} reservation={r} />
        ))}
      </ul>
    </section>
  )
}

function ReservationItem({ reservation: r }: { reservation: Reservation }) {
  const confirm = useConfirmReservation()
  const cancel = useCancelReservation()
  const busy = confirm.isPending || cancel.isPending
  const notify = useToast()
  const done = (what: string) => () => notify(`Reserva de ${r.clientName}, às ${r.time}, ${what}.`)
  const failure = confirm.error ?? cancel.error

  return (
    <li className="py-4 grid grid-cols-[4.5rem_1fr_auto] lg:grid-cols-[4.5rem_1fr_6rem_7rem_17rem] gap-x-4 gap-y-3 items-center">
      <span className={`text-2xl font-bold ${r.status === 'cancelled' ? 'line-through text-ink/70' : ''}`}>
        {r.time}
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold wrap-anywhere">{r.clientName}</p>
        {r.notes && <p className="text-ink/80 wrap-anywhere">{r.notes}</p>}
      </div>
      <span className="whitespace-nowrap">{plural(r.guests, 'pessoa', 'pessoas')}</span>
      <span className="col-span-full lg:col-span-1">
        <StatusBadge status={r.status} />
      </span>
      {r.status !== 'cancelled' && (
        <div className="col-span-full lg:col-span-1 flex gap-2 lg:justify-end">
          {r.status === 'pending' && (
            <Button
              size="sm"
              variant="success"
              disabled={busy}
              onClick={() => afterSuccess(confirm.mutateAsync(r.id), done('confirmada'))}
            >
              Confirmar
            </Button>
          )}
          <Button
            size="sm"
            variant="quiet"
            disabled={busy}
            onClick={() => afterSuccess(cancel.mutateAsync(r.id), done('cancelada'))}
          >
            Cancelar reserva
          </Button>
        </div>
      )}
      {failure && (
        <div className="col-span-full">
          <ErrorMessage>{errorMessage(failure)}</ErrorMessage>
        </div>
      )}
    </li>
  )
}

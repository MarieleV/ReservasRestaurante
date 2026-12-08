import { useState } from 'react'
import { Button, StatusBadge } from '@/shared/components/ui'
import type { Reservation, ReservationStatus } from '@/shared/types'
import { formatLongDate, plural } from '@/shared/utils'

type StatusFilter = 'all' | ReservationStatus

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'A confirmar' },
  { id: 'confirmed', label: 'Confirmadas' },
  { id: 'cancelled', label: 'Canceladas' },
]

interface ReservationsPanelProps {
  reservations: Reservation[]
  onConfirm: (id: string) => void
  onCancel: (id: string) => void
}

/** Livro de reservas: um bloco por dia, em ordem de horário. */
export function ReservationsPanel({ reservations, onConfirm, onCancel }: ReservationsPanelProps) {
  const [filter, setFilter] = useState<StatusFilter>('all')

  const byStatus = (status: StatusFilter) => reservations.filter(r => status === 'all' || r.status === status)
  const visible = byStatus(filter).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  const days = [...new Set(visible.map(r => r.date))]

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-5">Livro de reservas</h1>
      <div role="group" aria-label="Filtrar por situação" className="flex flex-wrap gap-2 mb-9">
        {FILTERS.map(f => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`h-11 px-4 rounded-lg border font-medium transition-colors ${filter === f.id ? 'bg-ink text-white border-ink' : 'border-ink/40 hover:border-ink'}`}
          >
            {f.label} <span className="font-bold ml-1">{byStatus(f.id).length}</span>
          </button>
        ))}
      </div>

      {days.length === 0 && <p className="text-lg">Nenhuma reserva nesta situação.</p>}

      <div className="space-y-10">
        {days.map(day => (
          <DaySection
            key={day}
            day={day}
            reservations={visible.filter(r => r.date === day)}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        ))}
      </div>
    </>
  )
}

function DaySection({ day, reservations, onConfirm, onCancel }: ReservationsPanelProps & { day: string }) {
  const expected = reservations.filter(r => r.status !== 'cancelled').reduce((sum, r) => sum + r.guests, 0)

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 border-b-2 border-ink pb-2">
        <h2 className="text-2xl font-bold">{formatLongDate(day)}</h2>
        {expected > 0 && <p className="text-ink/80">{plural(expected, 'pessoa', 'pessoas')} no dia</p>}
      </div>
      <ul className="divide-y divide-ink/15">
        {reservations.map(r => (
          <li
            key={r.id}
            className="py-4 grid grid-cols-[4.5rem_1fr_auto] lg:grid-cols-[4.5rem_1fr_6rem_7rem_17rem] gap-x-4 gap-y-3 items-center"
          >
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
                  <Button size="sm" variant="success" onClick={() => onConfirm(r.id)}>
                    Confirmar
                  </Button>
                )}
                <Button size="sm" variant="quiet" onClick={() => onCancel(r.id)}>
                  Cancelar reserva
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

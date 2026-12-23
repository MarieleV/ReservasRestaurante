import { useState } from 'react'
import { useCancelReservation, useMyReservations } from '@/modules/reservation/api'
import { NextReservation } from '@/modules/reservation/components/NextReservation'
import { ReservationActions } from '@/modules/reservation/components/ReservationActions'
import { ReservationRow } from '@/modules/reservation/components/ReservationRow'
import { errorMessage } from '@/shared/api/http'
import { ErrorMessage } from '@/shared/components/form'
import { afterSuccess, ListStatus } from '@/shared/components/listing'
import { TableSetting } from '@/shared/components/TableSetting'
import { useToast } from '@/shared/components/toastContext'
import { Button, Header } from '@/shared/components/ui'
import type { Reservation } from '@/shared/types'
import { formatLongDate, todayStr } from '@/shared/utils'
import { ProfilePanel } from '../components/ProfilePanel'

type Tab = 'reservations' | 'profile'

const TABS: { id: Tab; label: string }[] = [
  { id: 'reservations', label: 'Reservas' },
  { id: 'profile', label: 'Perfil' },
]

interface ClientDashboardProps {
  userId: number
  userName: string
  onNewReservation: () => void
  onEditReservation: (reservation: Reservation) => void
  onProfileSaved: (name: string) => void
  onAccountDeleted: () => void
  onLogout: () => void
}

export function ClientDashboard({
  userId,
  userName,
  onNewReservation,
  onEditReservation,
  onProfileSaved,
  onAccountDeleted,
  onLogout,
}: ClientDashboardProps) {
  const [tab, setTab] = useState<Tab>('reservations')
  const mine = useMyReservations()
  const cancel = useCancelReservation()
  const notify = useToast()
  const reservations = mine.data ?? []

  const today = todayStr()
  const isUpcoming = (r: Reservation) => r.status !== 'cancelled' && r.date >= today
  const byDate = [...reservations].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  const [next, ...later] = byDate.filter(isUpcoming)
  const history = byDate.filter(r => !isUpcoming(r)).reverse()

  const actionsFor = (r: Reservation) => ({
    reservation: r,
    onEdit: () => onEditReservation(r),
    onCancel: () =>
      afterSuccess(cancel.mutateAsync(r.id), () =>
        notify(`Reserva de ${formatLongDate(r.date)}, às ${r.time}, cancelada.`),
      ),
    busy: cancel.isPending,
  })

  return (
    <>
      <Header tabs={TABS} active={tab} onChange={setTab} userName={userName} onLogout={onLogout} />
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        {tab === 'profile' && <ProfilePanel userId={userId} onSaved={onProfileSaved} onDeleted={onAccountDeleted} />}

        {tab === 'reservations' && !mine.isSuccess && (
          <ListStatus
            pending={mine.isPending}
            error={mine.error}
            onRetry={() => void mine.refetch()}
            what="suas reservas"
          />
        )}

        {tab === 'reservations' && mine.isSuccess && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
              <h1 className="text-4xl font-bold tracking-tight">{next ? 'Sua próxima reserva' : 'Suas reservas'}</h1>
              {next && <Button onClick={onNewReservation}>Reservar mesa</Button>}
            </div>

            {cancel.error && (
              <div className="mb-6">
                <ErrorMessage>{errorMessage(cancel.error)}</ErrorMessage>
              </div>
            )}

            {next ? (
              <NextReservation {...actionsFor(next)} />
            ) : (
              <section className="bg-white rounded-3xl overflow-hidden grid md:grid-cols-[1fr_20rem]">
                <div className="p-6 sm:p-9 self-center">
                  <h2 className="text-2xl font-bold">Nenhuma mesa reservada</h2>
                  <p className="mt-1 mb-5 text-ink/80">Escolha o dia, o horário e quantas pessoas vêm.</p>
                  <Button onClick={onNewReservation}>Reservar mesa</Button>
                </div>
                <div className="bg-caramel p-4 grid place-items-center order-first md:order-none">
                  <TableSetting guests={2} className="shared-table size-44 md:size-64" />
                </div>
              </section>
            )}

            {later.length > 0 && (
              <section className="mt-12">
                <h2 className="text-2xl font-bold">Depois dessa</h2>
                <ul className="mt-2 divide-y divide-ink/15">
                  {later.map(r => (
                    <ReservationRow key={r.id} reservation={r}>
                      <ReservationActions {...actionsFor(r)} />
                    </ReservationRow>
                  ))}
                </ul>
              </section>
            )}

            {history.length > 0 && (
              <section className="mt-12">
                <h2 className="text-2xl font-bold">Anteriores e canceladas</h2>
                <ul className="mt-2 divide-y divide-ink/15">
                  {history.map(r => (
                    <ReservationRow key={r.id} reservation={r} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  )
}

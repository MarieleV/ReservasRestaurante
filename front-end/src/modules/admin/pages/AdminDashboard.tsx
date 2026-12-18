import { useState } from 'react'
import { Header } from '@/shared/components/ui'
import type { Client, Reservation } from '@/shared/types'
import { ClientsPanel } from '../components/ClientsPanel'
import { ReservationsPanel } from '../components/ReservationsPanel'

type Tab = 'reservations' | 'clients'

const TABS: { id: Tab; label: string }[] = [
  { id: 'reservations', label: 'Reservas' },
  { id: 'clients', label: 'Clientes' },
]

interface AdminDashboardProps {
  clients: Client[]
  reservations: Reservation[]
  onConfirm: (id: string) => void
  onCancel: (id: string) => void
  onDeleteClient: (id: string) => void
  onLogout: () => void
}

export function AdminDashboard({
  clients,
  reservations,
  onConfirm,
  onCancel,
  onDeleteClient,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<Tab>('reservations')

  return (
    <>
      <Header tabs={TABS} active={tab} onChange={setTab} userName="Administração" onLogout={onLogout} />
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        {tab === 'reservations' ? (
          <ReservationsPanel reservations={reservations} onConfirm={onConfirm} onCancel={onCancel} />
        ) : (
          <ClientsPanel clients={clients} reservations={reservations} onDelete={onDeleteClient} />
        )}
      </main>
    </>
  )
}

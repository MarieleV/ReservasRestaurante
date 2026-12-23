import { useState } from 'react'
import { Header } from '@/shared/components/ui'
import { ClientsPanel } from '../components/ClientsPanel'
import { ReservationsPanel } from '../components/ReservationsPanel'

type Tab = 'reservations' | 'clients'

const TABS: { id: Tab; label: string }[] = [
  { id: 'reservations', label: 'Reservas' },
  { id: 'clients', label: 'Clientes' },
]

/** Cada painel pede à API só a página que mostra. */
export function AdminDashboard({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('reservations')

  return (
    <>
      <Header tabs={TABS} active={tab} onChange={setTab} userName="Administração" onLogout={onLogout} />
      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12">
        {tab === 'reservations' ? <ReservationsPanel /> : <ClientsPanel />}
      </main>
    </>
  )
}

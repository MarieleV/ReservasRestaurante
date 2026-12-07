import { useState } from 'react'
import { NavBar, Tabs } from '@/shared/components/ui'
import type { Client, Reservation, ReservationStatus } from '@/shared/types'
import { ClientsPanel } from '../components/ClientsPanel'
import { ReservationsPanel } from '../components/ReservationsPanel'

interface AdminDashboardProps {
  clients: Client[]
  reservations: Reservation[]
  onConfirm: (id: string) => void
  onCancel: (id: string) => void
  onDeleteClient: (id: string) => void
  onLogout: () => void
}

export function AdminDashboard({ clients, reservations, onConfirm, onCancel, onDeleteClient, onLogout }: AdminDashboardProps) {
  const [tab, setTab] = useState<'reservations' | 'clients'>('reservations')

  const countByStatus = (status: ReservationStatus) => reservations.filter(r => r.status === status).length
  const stats = [
    { label: 'Total Reservas', value: reservations.length, color: 'text-ink' },
    { label: 'Pendentes', value: countByStatus('pending'), color: 'text-amber-600' },
    { label: 'Confirmadas', value: countByStatus('confirmed'), color: 'text-emerald-600' },
    { label: 'Clientes Cadastrados', value: clients.length, color: 'text-brand' },
  ]

  return (
    <div className="min-h-screen bg-cream">
      <NavBar isAdmin onLogout={onLogout} />

      <div className="max-w-6xl mx-auto px-6 py-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          {stats.map(s => (
            <div key={s.label} className="bg-white rounded-2xl border border-brand/10 p-5 shadow-sm flex flex-col justify-center">
              <div className={`text-5xl font-black tracking-tight ${s.color}`}>{s.value}</div>
              <div className="text-[11px] font-bold text-ink/40 mt-2 uppercase tracking-widest">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="mb-6"><Tabs tabs={[{ id: 'reservations', label: 'Gestão de Reservas' }, { id: 'clients', label: 'Base de Clientes' }]} active={tab} onChange={setTab} /></div>

        {tab === 'reservations'
          ? <ReservationsPanel reservations={reservations} onConfirm={onConfirm} onCancel={onCancel} />
          : <ClientsPanel clients={clients} reservations={reservations} onDelete={onDeleteClient} />}
      </div>
    </div>
  )
}

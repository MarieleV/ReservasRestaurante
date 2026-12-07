import { useState } from 'react'
import { Calendar, Plus } from 'lucide-react'
import { ReservationCard } from '@/modules/reservation/components/ReservationCard'
import { Button, NavBar, Tabs } from '@/shared/components/ui'
import type { Client, ProfileInput, Reservation } from '@/shared/types'
import { ProfilePanel } from '../components/ProfilePanel'

interface ClientDashboardProps {
  client: Client
  reservations: Reservation[]
  onNewReservation: () => void
  onEditReservation: (reservation: Reservation) => void
  onCancelReservation: (id: string) => void
  onUpdateProfile: (data: ProfileInput) => void
  onDeleteAccount: () => void
  onLogout: () => void
}

export function ClientDashboard({ client, reservations, onNewReservation, onEditReservation, onCancelReservation, onUpdateProfile, onDeleteAccount, onLogout }: ClientDashboardProps) {
  const [tab, setTab] = useState<'reservations' | 'profile'>('reservations')

  const sorted = [...reservations].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const active = sorted.filter(r => r.status !== 'cancelled')
  const cancelled = sorted.filter(r => r.status === 'cancelled')

  return (
    <div className="min-h-screen bg-cream">
      <NavBar userName={client.name} onLogout={onLogout} />

      <div className="max-w-4xl mx-auto px-6 py-10">
        <div className="mb-8"><Tabs tabs={[{ id: 'reservations', label: 'Minhas Reservas' }, { id: 'profile', label: 'Meu Perfil' }]} active={tab} onChange={setTab} /></div>

        {tab === 'profile' && <ProfilePanel client={client} onUpdate={onUpdateProfile} onDelete={onDeleteAccount} />}

        {tab === 'reservations' && (
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <div>
                <h2 className="text-3xl text-ink font-semibold font-serif">Reservas</h2>
                <p className="text-sm text-ink/50 mt-1">{active.length} reserva(s) ativa(s)</p>
              </div>
              <Button onClick={onNewReservation} className="sm:w-auto"><Plus className="w-4 h-4" /> Nova reserva</Button>
            </div>

            {active.length === 0 && (
              <div className="text-center py-24 bg-white/50 rounded-3xl border border-brand/5 border-dashed">
                <Calendar className="w-12 h-12 text-brand/20 mx-auto mb-4" />
                <p className="text-ink/50 mb-4">Você ainda não tem reservas ativas.</p>
                <button type="button" onClick={onNewReservation} className="text-sm text-accent font-bold hover:underline underline-offset-4">Fazer primeira reserva</button>
              </div>
            )}

            <div className="grid gap-4">
              {active.map(r => <ReservationCard key={r.id} reservation={r} onEdit={() => onEditReservation(r)} onCancel={() => onCancelReservation(r.id)} />)}
            </div>

            {cancelled.length > 0 && (
              <div className="mt-12">
                <div className="flex items-center gap-4 mb-6">
                  <div className="h-px bg-brand/10 flex-1" />
                  <span className="text-[11px] font-bold text-ink/40 uppercase tracking-widest">Histórico Cancelado</span>
                  <div className="h-px bg-brand/10 flex-1" />
                </div>
                <div className="grid gap-4 opacity-70 hover:opacity-100 transition-opacity">
                  {cancelled.map(r => <ReservationCard key={r.id} reservation={r} />)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

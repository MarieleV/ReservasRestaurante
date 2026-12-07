import { useState } from 'react'
import { CheckCircle, XCircle } from 'lucide-react'
import { Button, StatusBadge } from '@/shared/components/ui'
import type { Reservation, ReservationStatus } from '@/shared/types'
import { formatDate } from '@/shared/utils'
import { DataTable } from './DataTable'

type StatusFilter = 'all' | ReservationStatus

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'Pendentes' },
  { id: 'confirmed', label: 'Confirmadas' },
  { id: 'cancelled', label: 'Canceladas' },
]

const HEADERS = ['Cliente', 'Data', 'Horário', 'Pessoas', 'Observações', 'Status', 'Ações']

interface ReservationsPanelProps {
  reservations: Reservation[]
  onConfirm: (id: string) => void
  onCancel: (id: string) => void
}

export function ReservationsPanel({ reservations, onConfirm, onCancel }: ReservationsPanelProps) {
  const [filter, setFilter] = useState<StatusFilter>('all')

  const visible = reservations
    .filter(r => filter === 'all' || r.status === filter)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))

  return (
    <div>
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {FILTERS.map(f => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={`px-4 py-2 text-xs font-bold rounded-full border transition-all ${filter === f.id ? 'bg-brand text-cream border-brand shadow-md' : 'bg-white text-ink/60 border-brand/10 hover:border-brand/30'}`}>
            {f.label}
          </button>
        ))}
      </div>

      <DataTable headers={HEADERS} isEmpty={visible.length === 0} emptyMessage="Nenhuma reserva encontrada para este filtro.">
        {visible.map(r => (
          <tr key={r.id} className="hover:bg-cream/50 transition-colors">
            <td className="px-5 py-4 font-semibold text-ink whitespace-nowrap">{r.clientName}</td>
            <td className="px-5 py-4 text-ink/70 whitespace-nowrap">{formatDate(r.date)}</td>
            <td className="px-5 py-4 text-ink/70"><span className="bg-gray-100 px-2 py-1 rounded font-mono text-xs">{r.time}</span></td>
            <td className="px-5 py-4 text-ink/70">{r.guests}</td>
            <td className="px-5 py-4 text-ink/50 max-w-[200px] truncate">{r.notes || '—'}</td>
            <td className="px-5 py-4"><StatusBadge status={r.status} /></td>
            <td className="px-5 py-4">
              <div className="flex gap-2 whitespace-nowrap">
                {r.status === 'pending' && <Button size="sm" variant="success" onClick={() => onConfirm(r.id)}><CheckCircle className="w-3 h-3" /> Confirmar</Button>}
                {r.status !== 'cancelled' && <Button size="sm" variant="danger" onClick={() => onCancel(r.id)}><XCircle className="w-3 h-3" /> Cancelar</Button>}
              </div>
            </td>
          </tr>
        ))}
      </DataTable>
    </div>
  )
}

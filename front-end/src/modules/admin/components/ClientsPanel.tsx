import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Button } from '@/shared/components/ui'
import type { Client, Reservation } from '@/shared/types'
import { formatDate } from '@/shared/utils'
import { DataTable } from './DataTable'

const HEADERS = ['Nome', 'Contato', 'CPF', 'Cadastro', 'Reservas', '']

interface ClientsPanelProps {
  clients: Client[]
  reservations: Reservation[]
  onDelete: (id: string) => void
}

export function ClientsPanel({ clients, reservations, onDelete }: ClientsPanelProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  return (
    <DataTable headers={HEADERS} isEmpty={clients.length === 0} emptyMessage="Nenhum cliente cadastrado.">
      {clients.map(c => (
        <tr key={c.id} className="hover:bg-cream/50 transition-colors">
          <td className="px-5 py-4 font-semibold text-ink whitespace-nowrap">{c.name}</td>
          <td className="px-5 py-4 text-ink/70 whitespace-nowrap">
            <div className="flex flex-col"><span className="text-xs text-ink">{c.email}</span><span className="text-[11px] text-ink/50">{c.phone}</span></div>
          </td>
          <td className="px-5 py-4 text-ink/50 font-mono text-xs whitespace-nowrap">{c.cpf}</td>
          <td className="px-5 py-4 text-ink/50 whitespace-nowrap">{formatDate(c.createdAt.split('T')[0])}</td>
          <td className="px-5 py-4 font-semibold text-brand">{reservations.filter(r => r.clientId === c.id).length}</td>
          <td className="px-5 py-4 text-right">
            {confirmingId === c.id ? (
              <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                <span className="text-xs text-red-600 font-semibold mr-2">Confirmar?</span>
                <Button size="sm" variant="danger" onClick={() => { onDelete(c.id); setConfirmingId(null) }}>Sim</Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirmingId(null)}>Não</Button>
              </div>
            ) : (
              <button type="button" aria-label={`Excluir ${c.name}`} onClick={() => setConfirmingId(c.id)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
            )}
          </td>
        </tr>
      ))}
    </DataTable>
  )
}

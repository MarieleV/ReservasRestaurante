import { useState } from 'react'
import { Button } from '@/shared/components/ui'
import type { Client, Reservation } from '@/shared/types'
import { formatDate, plural } from '@/shared/utils'

interface ClientsPanelProps {
  clients: Client[]
  reservations: Reservation[]
  onDelete: (id: string) => void
}

export function ClientsPanel({ clients, reservations, onDelete }: ClientsPanelProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-5">{plural(clients.length, 'cliente', 'clientes')}</h1>
      {clients.length === 0 && <p className="text-lg">Os clientes aparecem aqui quando criam uma conta.</p>}
      <ul className="divide-y divide-ink/15 border-t-2 border-ink">
        {clients.map(c => (
          <li key={c.id} className="py-5 grid lg:grid-cols-[1.2fr_1.2fr_1fr_4rem] gap-x-6 gap-y-2 items-center">
            <div className="min-w-0">
              <p className="text-lg font-semibold wrap-anywhere">{c.name}</p>
              <p className="text-ink/80">CPF {c.cpf}</p>
            </div>
            <div className="min-w-0">
              <p className="wrap-anywhere">{c.email}</p>
              <p className="text-ink/80">{c.phone}</p>
            </div>
            <div>
              <p>{plural(reservations.filter(r => r.clientId === c.id).length, 'reserva', 'reservas')}</p>
              <p className="text-ink/80">Desde {formatDate(c.createdAt.split('T')[0])}</p>
            </div>
            {confirmingId === c.id ? (
              <div role="alert" className="col-span-full flex flex-wrap items-center gap-3">
                <p className="font-medium">Excluir {c.name} e todas as suas reservas?</p>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    onDelete(c.id)
                    setConfirmingId(null)
                  }}
                >
                  Excluir
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setConfirmingId(null)}>
                  Manter
                </Button>
              </div>
            ) : (
              <button
                type="button"
                aria-label={`Excluir ${c.name}`}
                onClick={() => setConfirmingId(c.id)}
                className="justify-self-start py-2 font-semibold underline underline-offset-4 decoration-ink/30 hover:decoration-ink"
              >
                Excluir
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

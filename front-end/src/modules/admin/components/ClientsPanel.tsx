import { useState } from 'react'
import { errorMessage } from '@/shared/api/http'
import { ErrorMessage } from '@/shared/components/form'
import { afterSuccess, ListStatus, Pagination, SearchBox, useDebounced } from '@/shared/components/listing'
import { useToast } from '@/shared/components/toastContext'
import { Button } from '@/shared/components/ui'
import type { Client } from '@/shared/types'
import { formatCpf, formatDate, formatPhone, plural, restaurantDateTime } from '@/shared/utils'
import { useClients, useDeleteClient } from '../api'

const PER_PAGE = 20

export function ClientsPanel() {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const settledSearch = useDebounced(search.trim())
  const list = useClients({ page, perPage: PER_PAGE, search: settledSearch })
  const clients = list.data?.items ?? []

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-5">
        {list.data ? plural(list.data.total, 'cliente', 'clientes') : 'Clientes'}
      </h1>
      <div className="flex mb-7">
        <SearchBox
          label="Buscar cliente"
          placeholder="Nome, e-mail ou CPF"
          value={search}
          onChange={value => {
            setSearch(value)
            setPage(1)
          }}
        />
      </div>

      <ListStatus pending={list.isPending} error={list.error} onRetry={() => void list.refetch()} what="os clientes" />
      {list.isSuccess && clients.length === 0 && (
        <p className="text-lg">
          {settledSearch ? 'Nenhum cliente encontrado.' : 'Os clientes aparecem aqui quando criam uma conta.'}
        </p>
      )}
      {clients.length > 0 && (
        <ul className="divide-y divide-ink/15 border-t-2 border-ink">
          {clients.map(c => (
            <ClientItem key={c.id} client={c} />
          ))}
        </ul>
      )}

      {list.data && <Pagination page={list.data} onChange={setPage} />}
    </>
  )
}

function ClientItem({ client: c }: { client: Client }) {
  const [confirming, setConfirming] = useState(false)
  const remove = useDeleteClient()
  const notify = useToast()

  return (
    <li className="py-5 grid lg:grid-cols-[1.2fr_1.2fr_1fr_4rem] gap-x-6 gap-y-2 items-center">
      <div className="min-w-0">
        <p className="text-lg font-semibold wrap-anywhere">{c.name}</p>
        <p className="text-ink/80">CPF {formatCpf(c.cpf)}</p>
      </div>
      <div className="min-w-0">
        <p className="wrap-anywhere">{c.email}</p>
        {c.phone && <p className="text-ink/80">{formatPhone(c.phone)}</p>}
      </div>
      <div>
        <p>{plural(c.activeReservations, 'reserva ativa', 'reservas ativas')}</p>
        <p className="text-ink/80">Desde {formatDate(restaurantDateTime(c.createdAt).date)}</p>
      </div>
      {confirming ? (
        <div role="alert" className="col-span-full flex flex-wrap items-center gap-3">
          <p className="font-medium">Excluir {c.name} e todas as suas reservas?</p>
          <Button
            size="sm"
            variant="danger"
            disabled={remove.isPending}
            onClick={() => afterSuccess(remove.mutateAsync(c.id), () => notify(`Cadastro de ${c.name} excluído.`))}
          >
            Excluir
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
            Manter
          </Button>
          {remove.error && <ErrorMessage>{errorMessage(remove.error)}</ErrorMessage>}
        </div>
      ) : (
        <button
          type="button"
          aria-label={`Excluir ${c.name}`}
          onClick={() => setConfirming(true)}
          className="justify-self-start py-2 font-semibold underline underline-offset-4 decoration-ink/30 hover:decoration-ink"
        >
          Excluir
        </button>
      )}
    </li>
  )
}

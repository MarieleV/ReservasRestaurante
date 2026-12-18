import { useState, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import type { Client, ProfileInput } from '@/shared/types'

interface ProfilePanelProps {
  client: Client
  onUpdate: (data: ProfileInput) => void
  onDelete: () => void
}

export function ProfilePanel({ client, onUpdate, onDelete }: ProfilePanelProps) {
  const [editing, setEditing] = useState(false)

  return (
    <div className="max-w-xl">
      <h1 className="text-4xl font-bold tracking-tight mb-7">Seu perfil</h1>
      {editing ? (
        <ProfileForm
          client={client}
          onSave={data => {
            onUpdate(data)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <ProfileDetails client={client} onEdit={() => setEditing(true)} onDelete={onDelete} />
      )}
    </div>
  )
}

function ProfileDetails({ client, onEdit, onDelete }: { client: Client; onEdit: () => void; onDelete: () => void }) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const details = [
    { label: 'Nome', value: client.name },
    { label: 'E-mail', value: client.email },
    { label: 'Telefone', value: client.phone },
    { label: 'CPF', value: client.cpf },
  ]

  return (
    <>
      <dl className="divide-y divide-ink/15 border-y border-ink/15 mb-7">
        {details.map(d => (
          <div key={d.label} className="py-4 grid grid-cols-[6rem_1fr] gap-4">
            <dt className="text-ink/80">{d.label}</dt>
            <dd className="text-lg font-medium wrap-anywhere">{d.value}</dd>
          </div>
        ))}
      </dl>
      {confirmingDelete ? (
        <div role="alert">
          <p className="text-lg font-medium mb-4">
            Excluir a conta apaga seus dados e suas reservas. Não dá para desfazer.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" onClick={onDelete}>
              Excluir conta
            </Button>
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
              Manter conta
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={onEdit}>Editar perfil</Button>
          <Button variant="quiet" onClick={() => setConfirmingDelete(true)}>
            Excluir conta
          </Button>
        </div>
      )}
    </>
  )
}

function ProfileForm({
  client,
  onSave,
  onCancel,
}: {
  client: Client
  onSave: (data: ProfileInput) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(client.name)
  const [phone, setPhone] = useState(client.phone)
  const [error, setError] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Preencha seu nome.')
    onSave({ name, phone })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input label="Nome completo" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required />
      <Input label="Telefone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex flex-wrap gap-3 pt-2">
        <Button type="submit">Salvar alterações</Button>
        <Button variant="secondary" onClick={onCancel}>
          Descartar
        </Button>
      </div>
    </form>
  )
}

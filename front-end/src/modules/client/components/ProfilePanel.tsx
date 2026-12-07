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
    <div className="max-w-md">
      <h2 className="text-3xl text-ink mb-8 font-semibold font-serif">Meu Perfil</h2>
      <div className="bg-white rounded-3xl border border-brand/10 p-8 shadow-sm">
        {editing ? (
          <ProfileForm client={client} onSave={data => { onUpdate(data); setEditing(false) }} onCancel={() => setEditing(false)} />
        ) : (
          <ProfileDetails client={client} onEdit={() => setEditing(true)} onDelete={onDelete} />
        )}
      </div>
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
    <div>
      <div className="space-y-6 mb-8">
        {details.map(d => (
          <div key={d.label}>
            <div className="text-[11px] font-bold text-brand/50 uppercase tracking-[0.15em] mb-1">{d.label}</div>
            <div className="text-base text-ink">{d.value}</div>
          </div>
        ))}
      </div>
      <div className="pt-6 border-t border-brand/10 flex flex-col gap-3">
        <Button variant="secondary" onClick={onEdit}>Editar informações</Button>
        {confirmingDelete ? (
          <div className="bg-red-50 p-4 rounded-xl border border-red-100">
            <span className="block text-sm text-red-800 font-semibold mb-3 text-center">Tem certeza? Esta ação é irreversível.</span>
            <div className="flex gap-2">
              <Button variant="danger" onClick={onDelete}>Sim, excluir</Button>
              <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>Cancelar</Button>
            </div>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirmingDelete(true)}>Excluir conta</Button>
        )}
      </div>
    </div>
  )
}

function ProfileForm({ client, onSave, onCancel }: { client: Client; onSave: (data: ProfileInput) => void; onCancel: () => void }) {
  const [name, setName] = useState(client.name)
  const [phone, setPhone] = useState(client.phone)
  const [error, setError] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Nome é obrigatório.')
    onSave({ name, phone })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input label="Nome completo" value={name} onChange={e => setName(e.target.value)} required />
      <Input label="Telefone" value={phone} onChange={e => setPhone(e.target.value)} />
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex gap-3 pt-4">
        <Button type="submit">Salvar</Button>
        <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  )
}

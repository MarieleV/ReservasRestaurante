import { useState, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import type { ActionError, Profile, ProfileInput } from '@/shared/types'
import { formatCpf, formatPhone } from '@/shared/utils'
import { useProfile } from '../useProfile'

interface ProfilePanelProps {
  userId: number
  /** Depois de salvar, com o nome novo. */
  onSaved: (name: string) => void
  /** Depois de a API excluir a conta. */
  onDeleted: () => void
}

export function ProfilePanel({ userId, onSaved, onDeleted }: ProfilePanelProps) {
  const { profile, loadError, update, remove } = useProfile(userId)
  const [editing, setEditing] = useState(false)

  return (
    <div className="max-w-xl">
      <h1 className="text-4xl font-bold tracking-tight mb-7">Seu perfil</h1>
      {!profile ? (
        loadError ? (
          <ErrorMessage>{loadError}</ErrorMessage>
        ) : (
          <p className="text-ink/80">Carregando seu perfil…</p>
        )
      ) : editing ? (
        <ProfileForm
          profile={profile}
          onSave={async data => {
            const error = await update(data)
            if (!error) {
              onSaved(data.name.trim())
              setEditing(false)
            }
            return error
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <ProfileDetails
          profile={profile}
          onEdit={() => setEditing(true)}
          onDelete={async () => {
            const error = await remove()
            if (!error) onDeleted()
            return error
          }}
        />
      )}
    </div>
  )
}

function ProfileDetails({
  profile,
  onEdit,
  onDelete,
}: {
  profile: Profile
  onEdit: () => void
  onDelete: () => Promise<ActionError>
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const details = [
    { label: 'Nome', value: profile.name },
    { label: 'E-mail', value: profile.email },
    { label: 'Telefone', value: formatPhone(profile.phone) },
    { label: 'CPF', value: formatCpf(profile.cpf) },
  ]

  const handleDelete = async () => {
    setDeleting(true)
    const failure = await onDelete()
    // Se deu certo, a tela já é outra.
    if (failure) {
      setError(failure)
      setDeleting(false)
    }
  }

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
        <div role="alert" className="space-y-4">
          <p className="text-lg font-medium">Excluir a conta apaga seus dados e suas reservas. Não dá para desfazer.</p>
          <ErrorMessage>{error}</ErrorMessage>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              Excluir conta
            </Button>
            <Button variant="secondary" onClick={() => setConfirmingDelete(false)} disabled={deleting}>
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
  profile,
  onSave,
  onCancel,
}: {
  profile: Profile
  onSave: (data: ProfileInput) => Promise<ActionError>
  onCancel: () => void
}) {
  const [name, setName] = useState(profile.name)
  const [phone, setPhone] = useState(formatPhone(profile.phone))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Preencha seu nome.')
    setSaving(true)
    const failure = await onSave({ name, phone })
    if (failure) {
      setError(failure)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Input label="Nome completo" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required />
      <Input label="Telefone" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} />
      <ErrorMessage>{error}</ErrorMessage>
      <div className="flex flex-wrap gap-3 pt-2">
        <Button type="submit" disabled={saving}>
          Salvar alterações
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Descartar
        </Button>
      </div>
    </form>
  )
}

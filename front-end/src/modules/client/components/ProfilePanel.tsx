import { useRef, useState, type FormEvent } from 'react'
import { errorMessage, errorsByField } from '@/shared/api/http'
import { ErrorMessage, Input } from '@/shared/components/form'
import { ListStatus } from '@/shared/components/listing'
import { useToast } from '@/shared/components/toastContext'
import { Button } from '@/shared/components/ui'
import type { Profile, ProfileInput } from '@/shared/types'
import { focusFirstInvalid, formatCpf, formatPhone, maskPhone, onlyDigits } from '@/shared/utils'
import { useProfile } from '../useProfile'

interface ProfilePanelProps {
  userId: number
  /** Depois de salvar, com o nome novo. */
  onSaved: (name: string) => void
  /** Depois de a API excluir a conta. */
  onDeleted: () => void
}

export function ProfilePanel({ userId, onSaved, onDeleted }: ProfilePanelProps) {
  const { profile, update, remove } = useProfile(userId)
  const [editing, setEditing] = useState(false)
  const notify = useToast()

  return (
    <div className="max-w-xl">
      <h1 className="text-4xl font-bold tracking-tight mb-7">Seu perfil</h1>
      {!profile.isSuccess ? (
        <ListStatus
          pending={profile.isPending}
          error={profile.error}
          onRetry={() => void profile.refetch()}
          what="seu perfil"
        />
      ) : editing ? (
        <ProfileForm
          profile={profile.data}
          saving={update.isPending}
          onSave={async data => {
            await update.mutateAsync({ data, email: profile.data.email })
            onSaved(data.name.trim())
            setEditing(false)
            notify('Perfil atualizado.')
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <ProfileDetails
          profile={profile.data}
          deleting={remove.isPending}
          deleteError={remove.error ? errorMessage(remove.error) : ''}
          onEdit={() => setEditing(true)}
          onDelete={() => remove.mutate(undefined, { onSuccess: onDeleted })}
        />
      )}
    </div>
  )
}

interface ProfileDetailsProps {
  profile: Profile
  deleting: boolean
  deleteError: string
  onEdit: () => void
  onDelete: () => void
}

function ProfileDetails({ profile, deleting, deleteError, onEdit, onDelete }: ProfileDetailsProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const details = [
    { label: 'Nome', value: profile.name },
    { label: 'E-mail', value: profile.email },
    { label: 'Telefone', value: profile.phone ? formatPhone(profile.phone) : 'Não informado' },
    { label: 'CPF', value: formatCpf(profile.cpf) },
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
        <div role="alert" className="space-y-4">
          <p className="text-lg font-medium">Excluir a conta apaga seus dados e suas reservas. Não dá para desfazer.</p>
          <ErrorMessage>{deleteError}</ErrorMessage>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" onClick={onDelete} disabled={deleting}>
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

type FieldName = keyof ProfileInput

interface ProfileFormProps {
  profile: Profile
  saving: boolean
  /** Lança o erro da API quando ela recusa. */
  onSave: (data: ProfileInput) => Promise<void>
  onCancel: () => void
}

function ProfileForm({ profile, saving, onSave, onCancel }: ProfileFormProps) {
  const [form, setForm] = useState({ name: profile.name, phone: formatPhone(profile.phone) })
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const [general, setGeneral] = useState('')
  const formRef = useRef<HTMLFormElement>(null)

  const change = (key: FieldName, value: string) => {
    setForm(prev => ({ ...prev, [key]: value }))
    setErrors(prev => ({ ...prev, [key]: undefined }))
  }

  const show = (fieldErrors: typeof errors, message = '') => {
    setErrors(fieldErrors)
    setGeneral(message)
    focusFirstInvalid(formRef.current)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid: typeof errors = {}
    if (!form.name.trim()) invalid.name = 'Preencha seu nome.'
    const phoneDigits = onlyDigits(form.phone).length
    if (phoneDigits > 0 && ![10, 11].includes(phoneDigits)) invalid.phone = 'Informe o telefone com DDD.'
    if (Object.keys(invalid).length > 0) return show(invalid)

    try {
      await onSave(form)
    } catch (failure) {
      const { fields, general } = errorsByField<FieldName>(failure, { nome: 'name', telefone: 'phone' })
      show(fields, general)
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      <Input
        label="Nome completo"
        autoComplete="name"
        value={form.name}
        error={errors.name}
        onChange={e => change('name', e.target.value)}
      />
      <Input
        label="Telefone (opcional)"
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        placeholder="(11) 99999-9999"
        value={form.phone}
        error={errors.phone}
        onChange={e => change('phone', maskPhone(e.target.value))}
      />
      <ErrorMessage>{general}</ErrorMessage>
      <div className="flex flex-wrap gap-3 pt-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Salvando…' : 'Salvar alterações'}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Descartar
        </Button>
      </div>
    </form>
  )
}

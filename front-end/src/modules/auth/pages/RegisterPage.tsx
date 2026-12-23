import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import type { ActionError, RegisterInput } from '@/shared/types'

interface RegisterPageProps {
  onRegister: (data: RegisterInput) => Promise<ActionError>
  onBack: () => void
}

export function RegisterPage({ onRegister, onBack }: RegisterPageProps) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', cpf: '', password: '', confirm: '' })
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm(prev => ({ ...prev, [key]: e.target.value })),
    required: true,
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const { confirm, ...data } = form
    if (data.password.length < 6) return setError('A senha precisa ter pelo menos 6 caracteres.')
    if (data.password !== confirm) return setError('As senhas não são iguais. Digite a mesma senha nos dois campos.')
    setSending(true)
    const failure = await onRegister(data)
    // Se deu certo, a tela já é outra.
    if (failure) {
      setError(failure)
      setSending(false)
    }
  }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-7">Crie sua conta</h1>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input label="Nome completo" autoComplete="name" {...field('name')} />
        <Input label="E-mail" type="email" autoComplete="email" {...field('email')} />
        <div className="grid sm:grid-cols-2 gap-5">
          <Input label="Telefone" type="tel" autoComplete="tel" placeholder="(11) 99999-9999" {...field('phone')} />
          <Input label="CPF" inputMode="numeric" placeholder="000.000.000-00" {...field('cpf')} />
        </div>
        <div className="grid sm:grid-cols-2 gap-5">
          <Input
            label="Senha"
            type="password"
            autoComplete="new-password"
            placeholder="6 ou mais caracteres"
            {...field('password')}
          />
          <Input label="Repita a senha" type="password" autoComplete="new-password" {...field('confirm')} />
        </div>
        <ErrorMessage>{error}</ErrorMessage>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" className="flex-1" disabled={sending}>
            Criar conta
          </Button>
          <Button variant="secondary" onClick={onBack} className="flex-1">
            Já tenho conta
          </Button>
        </div>
      </form>
    </>
  )
}

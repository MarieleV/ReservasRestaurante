import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { FormPage } from '@/shared/components/FormPage'
import { Button } from '@/shared/components/ui'
import type { ActionError, ClientInput } from '@/shared/types'

interface RegisterPageProps {
  onRegister: (data: ClientInput) => ActionError
  onBack: () => void
}

export function RegisterPage({ onRegister, onBack }: RegisterPageProps) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', cpf: '', password: '', confirm: '' })
  const [error, setError] = useState('')

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => setForm(prev => ({ ...prev, [key]: e.target.value })),
    required: true,
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const { confirm, ...data } = form
    if (data.password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.')
    if (data.password !== confirm) return setError('As senhas não coincidem.')
    setError(onRegister(data) ?? '')
  }

  return (
    <FormPage title="Crie sua conta" backLabel="Voltar ao login" onBack={onBack}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input label="Nome completo" placeholder="Ex: Ana Lima" {...field('name')} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Input label="E-mail" type="email" placeholder="seu@email.com" {...field('email')} />
          <Input label="Telefone" placeholder="(11) 99999-9999" {...field('phone')} />
        </div>
        <Input label="CPF" placeholder="000.000.000-00" {...field('cpf')} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Input label="Senha" type="password" placeholder="Mínimo 6 caracteres" {...field('password')} />
          <Input label="Confirmar senha" type="password" placeholder="Repita a senha" {...field('confirm')} />
        </div>
        <ErrorMessage>{error}</ErrorMessage>
        <div className="pt-4"><Button type="submit">Finalizar Cadastro</Button></div>
      </form>
    </FormPage>
  )
}

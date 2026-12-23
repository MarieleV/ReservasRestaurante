import { useRef, useState, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import type { FormFailure, RegisterInput } from '@/shared/types'
import { focusFirstInvalid, maskCpf, maskPhone, onlyDigits } from '@/shared/utils'

type FieldName = keyof RegisterInput | 'confirm'
type FieldErrors = Partial<Record<FieldName, string>>

interface RegisterPageProps {
  /** `null` quando deu certo; senão, os motivos, por campo e gerais. */
  onRegister: (data: RegisterInput) => Promise<FormFailure<keyof RegisterInput> | null>
  onBack: () => void
}

const EMPTY = { name: '', email: '', phone: '', cpf: '', password: '', confirm: '' }

/** O que dá para conferir antes de enviar. CPF válido e e-mail livre, só a API sabe. */
function check(form: typeof EMPTY): FieldErrors {
  const errors: FieldErrors = {}
  if (!form.name.trim()) errors.name = 'Preencha seu nome.'
  if (!form.email.trim()) errors.email = 'Preencha seu e-mail.'
  else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = 'Confira o e-mail: falta o @ ou o domínio.'
  if (![10, 11].includes(onlyDigits(form.phone).length)) errors.phone = 'Informe o telefone com DDD.'
  if (onlyDigits(form.cpf).length !== 11) errors.cpf = 'O CPF tem 11 números.'
  if (form.password.length < 6) errors.password = 'A senha precisa ter pelo menos 6 caracteres.'
  else if (form.password !== form.confirm) errors.confirm = 'As senhas não são iguais.'
  return errors
}

export function RegisterPage({ onRegister, onBack }: RegisterPageProps) {
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [general, setGeneral] = useState('')
  const [sending, setSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const show = (fieldErrors: FieldErrors, message = '') => {
    setErrors(fieldErrors)
    setGeneral(message)
    focusFirstInvalid(formRef.current)
  }

  const field = (key: FieldName, mask?: (value: string) => string) => ({
    value: form[key],
    error: errors[key],
    onChange: (e: { target: { value: string } }) => {
      const value = mask ? mask(e.target.value) : e.target.value
      setForm(prev => ({ ...prev, [key]: value }))
      // O erro do campo some quando a pessoa começa a corrigir.
      if (errors[key]) setErrors(prev => ({ ...prev, [key]: undefined }))
    },
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = check(form)
    if (Object.keys(invalid).length > 0) return show(invalid)

    setSending(true)
    const { name, email, phone, cpf, password } = form
    const failure = await onRegister({ name, email, phone, cpf, password })
    // Se deu certo, a tela já é outra.
    if (failure) {
      show(failure.fields, failure.general)
      setSending(false)
    }
  }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-7">Crie sua conta</h1>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
        <Input label="Nome completo" autoComplete="name" {...field('name')} />
        <Input label="E-mail" type="email" autoComplete="email" {...field('email')} />
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <Input
            label="Telefone"
            type="tel"
            autoComplete="tel"
            inputMode="numeric"
            placeholder="(11) 99999-9999"
            {...field('phone', maskPhone)}
          />
          <Input label="CPF" inputMode="numeric" placeholder="000.000.000-00" {...field('cpf', maskCpf)} />
        </div>
        <div className="grid sm:grid-cols-2 gap-5 items-start">
          <Input
            label="Senha"
            type="password"
            autoComplete="new-password"
            placeholder="6 ou mais caracteres"
            {...field('password')}
          />
          <Input label="Repita a senha" type="password" autoComplete="new-password" {...field('confirm')} />
        </div>
        <ErrorMessage>{general}</ErrorMessage>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" className="flex-1" disabled={sending}>
            {sending ? 'Criando a conta…' : 'Criar conta'}
          </Button>
          <Button variant="secondary" onClick={onBack} className="flex-1">
            Já tenho conta
          </Button>
        </div>
      </form>
    </>
  )
}

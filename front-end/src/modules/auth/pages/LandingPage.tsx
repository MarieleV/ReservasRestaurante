import { useState, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import { ADMIN_EMAIL } from '@/shared/constants'
import type { ActionError } from '@/shared/types'
import { AuthLayout } from '../components/AuthLayout'

interface LandingPageProps {
  onLogin: (email: string, password: string) => ActionError
  onRegister: () => void
}

export function LandingPage({ onLogin, onRegister }: LandingPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(onLogin(email, password) ?? '')
  }

  return (
    <AuthLayout title="Entre para reservar sua mesa">
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input label="E-mail" type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setError('') }} required />
        <Input label="Senha" type="password" autoComplete="current-password" value={password} onChange={e => { setPassword(e.target.value); setError('') }} required />
        <ErrorMessage>{error}</ErrorMessage>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" className="flex-1">Entrar</Button>
          <Button variant="secondary" onClick={onRegister} className="flex-1">Criar conta</Button>
        </div>
      </form>
      <p className="mt-10 text-plum/80">Equipe do restaurante: entre com {ADMIN_EMAIL}</p>
    </AuthLayout>
  )
}

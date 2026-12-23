import { useState, type FormEvent } from 'react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import type { ActionError } from '@/shared/types'

interface LandingPageProps {
  onLogin: (email: string, password: string) => Promise<ActionError>
  onRegister: () => void
  /** Por que a pessoa voltou para cá, como a sessão ter expirado. */
  notice?: string
}

export function LandingPage({ onLogin, onRegister, notice }: LandingPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSending(true)
    const failure = await onLogin(email, password)
    // Se deu certo, a tela já é outra.
    if (failure) {
      setError(failure)
      setSending(false)
    }
  }

  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight mb-7">Entre para reservar sua mesa</h1>
      {notice && <p className="mb-5 font-medium border-l-4 border-caramel pl-3 py-1">{notice}</p>}
      <form onSubmit={handleSubmit} className="space-y-5">
        <Input
          label="E-mail"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => {
            setEmail(e.target.value)
            setError('')
          }}
          required
        />
        <Input
          label="Senha"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => {
            setPassword(e.target.value)
            setError('')
          }}
          required
        />
        <ErrorMessage>{error}</ErrorMessage>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button type="submit" className="flex-1" disabled={sending}>
            Entrar
          </Button>
          <Button variant="secondary" onClick={onRegister} className="flex-1">
            Criar conta
          </Button>
        </div>
      </form>
    </>
  )
}

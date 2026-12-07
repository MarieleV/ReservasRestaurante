import { useState, type FormEvent } from 'react'
import { Mail, Lock, LogIn } from 'lucide-react'
import { ErrorMessage, Input } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'
import { ADMIN_EMAIL } from '@/shared/constants'
import type { ActionError } from '@/shared/types'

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
    <div className="min-h-screen flex flex-col md:flex-row bg-cream">
      <div className="md:w-[45%] bg-brand flex flex-col items-center justify-center px-10 py-16 min-h-[300px] md:min-h-screen relative overflow-hidden shadow-2xl z-10">
        <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'repeating-linear-gradient(45deg, var(--color-cream) 0, var(--color-cream) 2px, transparent 0, transparent 20px)' }} />
        <div className="relative text-center max-w-sm z-10">
          <div className="text-accent text-[11px] tracking-[0.4em] font-bold mb-8 uppercase">Restaurante</div>
          <h1 className="text-cream text-7xl md:text-8xl mb-8 drop-shadow-lg font-serif italic leading-none md:leading-none">Nobre</h1>
          <div className="w-16 h-[2px] bg-accent mx-auto mb-8 rounded-full" />
          <p className="text-cream/70 text-base leading-relaxed font-light">Uma experiência gastronômica singular, onde cada refeição se torna uma memória duradoura.</p>
        </div>
      </div>

      <div className="md:w-[55%] flex items-center justify-center px-8 py-16">
        <div className="w-full max-w-md">
          <div className="mb-10">
            <h2 className="text-4xl text-ink mb-2 font-semibold font-serif">Bem-vindo</h2>
            <p className="text-base text-ink/50">Acesse sua conta para gerenciar suas reservas.</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-6">
            <Input label="E-mail" icon={Mail} type="email" value={email} onChange={e => { setEmail(e.target.value); setError('') }} placeholder="seu@email.com" required />
            <Input label="Senha" icon={Lock} type="password" value={password} onChange={e => { setPassword(e.target.value); setError('') }} placeholder="••••••••" required />
            <ErrorMessage>{error}</ErrorMessage>
            <div className="pt-2"><Button type="submit">Entrar <LogIn className="w-4 h-4" /></Button></div>
          </form>
          <div className="mt-8 text-center flex items-center justify-center gap-2">
            <span className="text-sm text-ink/50">Não tem conta? </span>
            <button type="button" onClick={onRegister} className="text-sm text-accent font-bold hover:text-accent-dark transition-colors">Cadastre-se agora</button>
          </div>
          <div className="mt-16 pt-6 border-t border-brand/10 text-xs text-ink/30 text-center font-mono">
            Acesso administrador: {ADMIN_EMAIL}
          </div>
        </div>
      </div>
    </div>
  )
}

import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { homeOf, useAuth, type Account, type Role } from '@/modules/auth/authContext'
import { ErrorMessage } from '@/shared/components/form'
import { Button } from '@/shared/components/ui'

/** Enquanto a API confere a sessão. Sem isto, um F5 mostraria o login por um instante. */
export function LoadingScreen() {
  return (
    <main className="min-h-screen grid place-items-center">
      <p role="status" className="text-lg text-ink/80">
        Carregando…
      </p>
    </main>
  )
}

/** A API não respondeu ao conferir a sessão. */
export function UnreachableScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <main className="min-h-screen grid place-items-center px-5">
      <div className="max-w-md space-y-5">
        <h1 className="text-3xl font-bold tracking-tight">Não conseguimos abrir o Nobre</h1>
        <ErrorMessage>{message}</ErrorMessage>
        <Button onClick={onRetry}>Tentar de novo</Button>
      </div>
    </main>
  )
}

interface RequireRoleProps {
  role: Role
  children: (account: Account) => ReactNode
}

/**
 * Mostra a página só para quem tem o papel. Sem sessão, vai para o login; com outro papel, para a
 * própria área. É conforto de navegação: quem protege os dados é a API, que confere o papel a cada pedido.
 */
export function RequireRole({ role, children }: RequireRoleProps) {
  const { state } = useAuth()
  if (state.status === 'loading') return <LoadingScreen />
  if (state.status !== 'authenticated') return <Navigate to="/" replace />
  if (state.account.role !== role) return <Navigate to={homeOf(state.account.role)} replace />
  return children(state.account)
}

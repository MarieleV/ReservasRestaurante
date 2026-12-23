import { createContext, useContext } from 'react'
import type { ActionError, FormFailure, RegisterInput } from '@/shared/types'

export type Role = 'admin' | 'client'

/** Quem está conectado, como a API descreve. Sem senha nem token: o token fica num cookie HttpOnly. */
export interface Account {
  id: number
  name: string
  email: string
  role: Role
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous'; notice?: string }
  | { status: 'authenticated'; account: Account }
  /** A API não respondeu ao conferir a sessão: não dá para saber se há uma. */
  | { status: 'unreachable'; message: string }

export interface Auth {
  state: AuthState
  login: (email: string, password: string) => Promise<ActionError>
  register: (data: RegisterInput) => Promise<FormFailure<keyof RegisterInput> | null>
  logout: () => Promise<void>
  /** Depois de editar o perfil, para o cabeçalho mostrar o nome novo. */
  rename: (name: string) => void
  /** Confere a sessão de novo, depois de a API não responder. */
  retry: () => void
}

export const AuthContext = createContext<Auth | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth precisa estar dentro de <AuthProvider>.')
  return auth
}

export const homeOf = (role: Role) => (role === 'admin' ? '/admin' : '/client')

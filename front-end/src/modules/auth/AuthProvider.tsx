import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { api, ApiError, errorMessage, errorsByField, whenSessionExpires } from '@/shared/api/http'
import { useToast } from '@/shared/components/toastContext'
import { AuthContext, type Account, type Auth, type AuthState } from './authContext'

/** A conta como a API devolve em /auth/login e /auth/me. */
interface ApiAccount {
  id: number
  nome: string
  email: string
  papel: 'admin' | 'cliente'
}

const toAccount = (a: ApiAccount): Account => ({
  id: a.id,
  name: a.nome,
  email: a.email,
  role: a.papel === 'admin' ? 'admin' : 'client',
})

const EXPIRED = 'Sua sessão expirou. Entre de novo para continuar.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const queryClient = useQueryClient()
  const notify = useToast()

  // Ao abrir ou recarregar a página, o cookie diz se ainda há uma sessão. Só o 401 quer dizer "sem
  // sessão": com a API fora do ar, mandar para o login pareceria que a pessoa foi desconectada.
  useEffect(() => {
    let active = true
    api<ApiAccount>('/auth/me')
      .then(account => active && setState({ status: 'authenticated', account: toAccount(account) }))
      .catch(error => {
        if (!active) return
        const noSession = error instanceof ApiError && error.status === 401
        setState(noSession ? { status: 'anonymous' } : { status: 'unreachable', message: errorMessage(error) })
      })
    return () => {
      active = false
    }
  }, [attempt])

  const retry = () => {
    setState({ status: 'loading' })
    setAttempt(n => n + 1)
  }

  useEffect(() => {
    whenSessionExpires(() => {
      queryClient.clear()
      setState(current => (current.status === 'authenticated' ? { status: 'anonymous', notice: EXPIRED } : current))
    })
    return () => whenSessionExpires(null)
  }, [queryClient])

  const login: Auth['login'] = async (email, password) => {
    try {
      const account = await api<ApiAccount>('/auth/login', { method: 'POST', body: { email, senha: password } })
      // Nada do que a conta anterior viu fica em memória para a próxima.
      queryClient.clear()
      setState({ status: 'authenticated', account: toAccount(account) })
      return null
    } catch (error) {
      return errorMessage(error)
    }
  }

  const register: Auth['register'] = async data => {
    try {
      await api('/clientes', {
        method: 'POST',
        body: { nome: data.name, email: data.email, cpf: data.cpf, telefone: data.phone, senha: data.password },
      })
    } catch (error) {
      return errorsByField(error, { nome: 'name', email: 'email', cpf: 'cpf', telefone: 'phone', senha: 'password' })
    }
    const failure = await login(data.email, data.password)
    if (failure) return { fields: {}, general: failure }
    notify(`Conta criada. Boas-vindas, ${data.name.trim().split(/\s+/)[0]}!`)
    return null
  }

  const logout = async () => {
    // Mesmo sem resposta da API, a interface sai: o cookie vence sozinho em uma hora.
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
    queryClient.clear()
    setState({ status: 'anonymous' })
  }

  const rename = (name: string) =>
    setState(current =>
      current.status === 'authenticated' ? { ...current, account: { ...current.account, name } } : current,
    )

  return (
    <AuthContext.Provider value={{ state, login, register, logout, rename, retry }}>{children}</AuthContext.Provider>
  )
}

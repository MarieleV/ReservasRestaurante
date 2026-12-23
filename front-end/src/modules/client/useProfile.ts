import { useEffect, useState } from 'react'
import { api, errorMessage } from '@/shared/api/http'
import type { ActionError, Profile, ProfileInput } from '@/shared/types'

/** O usuário como a API devolve em /usuarios/:id. */
interface ApiUser {
  id: number
  nome: string
  email: string
  cpf: string | null
  telefone: string | null
}

const toProfile = (u: ApiUser): Profile => ({ name: u.nome, email: u.email, phone: u.telefone ?? '', cpf: u.cpf ?? '' })

/** Os dados da conta conectada: ler, alterar e excluir, pela API. */
export function useProfile(userId: number) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    api<ApiUser>(`/usuarios/${userId}`)
      .then(user => active && setProfile(toProfile(user)))
      .catch(error => active && setLoadError(errorMessage(error)))
    return () => {
      active = false
    }
  }, [userId])

  const update = async (data: ProfileInput): Promise<ActionError> => {
    if (!profile) return 'Seu perfil ainda está carregando.'
    try {
      await api(`/usuarios/${userId}`, {
        method: 'PUT',
        // A API pede o e-mail junto; ele não muda por aqui.
        body: { nome: data.name, email: profile.email, telefone: data.phone.trim() || null },
      })
      // Lê de novo: a API guarda o telefone só com os números.
      setProfile(toProfile(await api<ApiUser>(`/usuarios/${userId}`)))
      return null
    } catch (error) {
      return errorMessage(error)
    }
  }

  const remove = async (): Promise<ActionError> => {
    try {
      await api(`/usuarios/${userId}`, { method: 'DELETE' })
      return null
    } catch (error) {
      return errorMessage(error)
    }
  }

  return { profile, loadError, update, remove }
}

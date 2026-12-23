import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/shared/api/http'
import type { Profile, ProfileInput } from '@/shared/types'
import { onlyDigits } from '@/shared/utils'

/** O usuário como a API devolve em /usuarios/:id. */
interface ApiUser {
  id: number
  nome: string
  email: string
  cpf: string | null
  telefone: string | null
}

const toProfile = (u: ApiUser): Profile => ({ name: u.nome, email: u.email, phone: u.telefone ?? '', cpf: u.cpf ?? '' })

const profileKey = (userId: number) => ['usuarios', userId] as const

/** Os dados da conta conectada: ler, alterar e excluir, pela API. */
export function useProfile(userId: number) {
  const queryClient = useQueryClient()
  const profile = useQuery({
    queryKey: profileKey(userId),
    queryFn: async () => toProfile(await api<ApiUser>(`/usuarios/${userId}`)),
  })

  const update = useMutation({
    mutationFn: ({ data, email }: { data: ProfileInput; email: string }) =>
      api(`/usuarios/${userId}`, {
        method: 'PUT',
        // A API pede o e-mail junto; ele não muda por aqui.
        body: { nome: data.name.trim(), email, telefone: onlyDigits(data.phone) || null },
      }),
    // Lê de novo: a API guarda o telefone só com os números.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(userId) }),
  })

  const remove = useMutation({ mutationFn: () => api(`/usuarios/${userId}`, { method: 'DELETE' }) })

  return { profile, update, remove }
}

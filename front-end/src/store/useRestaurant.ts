import { useEffect, useState } from 'react'
import { validateReservation } from '@/modules/reservation/rules'
import { ADMIN_EMAIL, ADMIN_PASSWORD, SEED_CLIENTS, SEED_RESERVATIONS } from '@/shared/constants'
import type {
  ActionError,
  Client,
  ClientInput,
  ProfileInput,
  Reservation,
  ReservationInput,
  ReservationStatus,
} from '@/shared/types'
import { load } from '@/shared/utils'

type Session = { role: 'admin' } | { role: 'client'; clientId: string } | null

/**
 * Dados e operações do restaurante, salvos no localStorage.
 * É o único ponto a trocar quando o front-end passar a usar a API.
 */
export function useRestaurant() {
  const [session, setSession] = useState<Session>(null)
  const [clients, setClients] = useState<Client[]>(() => load('nobre_clients', SEED_CLIENTS))
  const [reservations, setReservations] = useState<Reservation[]>(() => load('nobre_reservations', SEED_RESERVATIONS))

  useEffect(() => {
    localStorage.setItem('nobre_clients', JSON.stringify(clients))
  }, [clients])
  useEffect(() => {
    localStorage.setItem('nobre_reservations', JSON.stringify(reservations))
  }, [reservations])

  const isAdmin = session?.role === 'admin'
  const currentUser = session?.role === 'client' ? clients.find(c => c.id === session.clientId) : undefined

  // Autenticação
  const login = (email: string, password: string): ActionError => {
    if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      setSession({ role: 'admin' })
      return null
    }
    const client = clients.find(c => c.email === email && c.password === password)
    if (!client) return 'E-mail ou senha incorretos. Confira os dados e tente de novo.'
    setSession({ role: 'client', clientId: client.id })
    return null
  }

  const logout = () => setSession(null)

  // Clientes
  const registerClient = (data: ClientInput): ActionError => {
    if (clients.some(c => c.email === data.email)) return 'Este e-mail já tem uma conta. Entre com ele ou use outro.'
    if (clients.some(c => c.cpf === data.cpf)) return 'Este CPF já tem uma conta.'
    const client: Client = { ...data, id: `c${Date.now()}`, createdAt: new Date().toISOString() }
    setClients(prev => [...prev, client])
    setSession({ role: 'client', clientId: client.id })
    return null
  }

  const updateClient = (id: string, data: ProfileInput) =>
    setClients(prev => prev.map(c => (c.id === id ? { ...c, ...data } : c)))

  const deleteClient = (id: string) => {
    setClients(prev => prev.filter(c => c.id !== id))
    setReservations(prev => prev.filter(r => r.clientId !== id))
    if (currentUser?.id === id) logout()
  }

  // Reservas
  const createReservation = (data: ReservationInput): ActionError => {
    if (!currentUser) return 'Não autenticado.'
    const error = validateReservation(reservations, currentUser.id, data)
    if (error) return error
    setReservations(prev => [
      ...prev,
      {
        ...data,
        id: `r${Date.now()}`,
        clientId: currentUser.id,
        clientName: currentUser.name,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ])
    return null
  }

  const editReservation = (id: string, data: ReservationInput): ActionError => {
    if (!currentUser) return 'Não autenticado.'
    const error = validateReservation(reservations, currentUser.id, data, id)
    if (error) return error
    setReservations(prev => prev.map(r => (r.id === id ? { ...r, ...data } : r)))
    return null
  }

  const setStatus = (id: string, status: ReservationStatus) =>
    setReservations(prev => prev.map(r => (r.id === id ? { ...r, status } : r)))

  return {
    isAdmin,
    currentUser,
    clients,
    reservations,
    login,
    logout,
    registerClient,
    updateClient,
    deleteClient,
    createReservation,
    editReservation,
    confirmReservation: (id: string) => setStatus(id, 'confirmed'),
    cancelReservation: (id: string) => setStatus(id, 'cancelled'),
  }
}

import { useEffect, useState } from 'react'
import { validateReservation } from '@/modules/reservation/rules'
import { SEED_CLIENTS, SEED_RESERVATIONS } from '@/shared/constants'
import type { ActionError, Client, Reservation, ReservationInput, ReservationStatus } from '@/shared/types'
import { load } from '@/shared/utils'

const CLIENTS_KEY = 'nobre_clientes_exemplo'
const RESERVATIONS_KEY = 'nobre_reservations'
/** Onde as versões anteriores guardavam os clientes, com a senha de cada um. */
const OLD_CLIENTS_KEY = 'nobre_clients'

/** Quem faz a reserva: o cliente conectado. */
export interface ReservationOwner {
  id: string
  name: string
}

/**
 * Reservas e clientes de exemplo, salvos no localStorage, até o front-end ler as reservas da API.
 * A conta (login, cadastro, sessão e perfil) já vem da API: veja AuthProvider.
 */
export function useRestaurant() {
  const [clients, setClients] = useState<Client[]>(() => {
    localStorage.removeItem(OLD_CLIENTS_KEY)
    return load(CLIENTS_KEY, SEED_CLIENTS)
  })
  const [reservations, setReservations] = useState<Reservation[]>(() => load(RESERVATIONS_KEY, SEED_RESERVATIONS))

  useEffect(() => {
    localStorage.setItem(CLIENTS_KEY, JSON.stringify(clients))
  }, [clients])
  useEffect(() => {
    localStorage.setItem(RESERVATIONS_KEY, JSON.stringify(reservations))
  }, [reservations])

  /** Tira o cliente da lista e apaga as reservas dele. */
  const deleteClient = (id: string) => {
    setClients(prev => prev.filter(c => c.id !== id))
    setReservations(prev => prev.filter(r => r.clientId !== id))
  }

  const createReservation = (owner: ReservationOwner, data: ReservationInput): ActionError => {
    const error = validateReservation(reservations, owner.id, data)
    if (error) return error
    setReservations(prev => [
      ...prev,
      {
        ...data,
        id: `r${Date.now()}`,
        clientId: owner.id,
        clientName: owner.name,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    ])
    return null
  }

  const editReservation = (owner: ReservationOwner, id: string, data: ReservationInput): ActionError => {
    const error = validateReservation(reservations, owner.id, data, id)
    if (error) return error
    setReservations(prev => prev.map(r => (r.id === id ? { ...r, ...data } : r)))
    return null
  }

  const setStatus = (id: string, status: ReservationStatus) =>
    setReservations(prev => prev.map(r => (r.id === id ? { ...r, status } : r)))

  return {
    clients,
    reservations,
    deleteClient,
    createReservation,
    editReservation,
    confirmReservation: (id: string) => setStatus(id, 'confirmed'),
    cancelReservation: (id: string) => setStatus(id, 'cancelled'),
  }
}

export type ReservationStatus = 'pending' | 'confirmed' | 'cancelled'

export interface Client {
  id: string
  name: string
  email: string
  phone: string
  cpf: string
  password: string
  createdAt: string
}

export interface Reservation {
  id: string
  clientId: string
  clientName: string
  date: string
  time: string
  guests: number
  status: ReservationStatus
  notes: string
  createdAt: string
}

export type ClientInput = Omit<Client, 'id' | 'createdAt'>
export type ProfileInput = Pick<Client, 'name' | 'phone'>
export type ReservationInput = Pick<Reservation, 'date' | 'time' | 'guests' | 'notes'>

/** Mensagem de erro para exibir ao usuário, ou `null` quando a operação deu certo. */
export type ActionError = string | null

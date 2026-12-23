export type ReservationStatus = 'pending' | 'confirmed' | 'cancelled'

/** Cliente como o painel do administrador mostra. Sem senha: quem confere a senha é a API. */
export interface Client {
  id: string
  name: string
  email: string
  phone: string
  cpf: string
  createdAt: string
}

/** Os dados da própria conta, lidos da API. Telefone e CPF chegam só com os números. */
export interface Profile {
  name: string
  email: string
  phone: string
  cpf: string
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

export type RegisterInput = Pick<Client, 'name' | 'email' | 'phone' | 'cpf'> & { password: string }
export type ProfileInput = Pick<Profile, 'name' | 'phone'>
export type ReservationInput = Pick<Reservation, 'date' | 'time' | 'guests' | 'notes'>

/** Mensagem de erro para exibir ao usuário, ou `null` quando a operação deu certo. */
export type ActionError = string | null

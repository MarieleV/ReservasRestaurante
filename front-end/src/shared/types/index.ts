export type ReservationStatus = 'pending' | 'confirmed' | 'cancelled'

/** Uma reserva, com a data e o horário no calendário do restaurante. */
export interface Reservation {
  id: number
  clientName: string
  /** AAAA-MM-DD */
  date: string
  /** HH:MM */
  time: string
  guests: number
  status: ReservationStatus
  notes: string
}

/** Um cliente, como o painel do administrador mostra. Sem senha: quem confere a senha é a API. */
export interface Client {
  id: number
  name: string
  email: string
  /** Só os números. */
  phone: string
  /** Só os números. */
  cpf: string
  createdAt: string
  activeReservations: number
}

/** Os dados da própria conta, lidos da API. Telefone e CPF chegam só com os números. */
export interface Profile {
  name: string
  email: string
  phone: string
  cpf: string
}

/** Uma página de resultados da API. `total` conta tudo o que o filtro encontrou. */
export interface Page<T> {
  items: T[]
  total: number
  page: number
  perPage: number
}

export type RegisterInput = Pick<Client, 'name' | 'email' | 'phone' | 'cpf'> & { password: string }
export type ProfileInput = Pick<Profile, 'name' | 'phone'>
export type ReservationInput = Pick<Reservation, 'date' | 'time' | 'guests' | 'notes'>

/** Mensagem de erro para exibir ao usuário, ou `null` quando a operação deu certo. */
export type ActionError = string | null

/** Por que um formulário foi recusado: o motivo de cada campo e o que não é de um campo só. */
export interface FormFailure<F extends string> {
  fields: Partial<Record<F, string>>
  general: string
}

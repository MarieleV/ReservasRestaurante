import { describe, expect, it } from 'vitest'
import { MAX_PER_SLOT } from '@/shared/constants'
import type { Reservation } from '@/shared/types'
import { validateReservation } from './rules'

const WEDNESDAY = '2027-03-10'
const input = { date: WEDNESDAY, time: '20:00', guests: 2, notes: '' }

const reservation = (data: Partial<Reservation>): Reservation => ({
  ...input,
  id: 'r1',
  clientId: 'ana',
  clientName: 'Ana',
  status: 'pending',
  createdAt: '2027-01-01T00:00:00Z',
  ...data,
})

const fullSlot = (data: Partial<Reservation> = {}) =>
  Array.from({ length: MAX_PER_SLOT }, (_, i) => reservation({ id: `r${i}`, clientId: `cliente${i}`, ...data }))

describe('validateReservation', () => {
  it('aceita um dia útil com vaga', () => {
    expect(validateReservation([], 'ana', input)).toBeNull()
  })

  it.each([
    ['sábado', '2027-03-13'],
    ['domingo', '2027-03-14'],
  ])('recusa %s', (_, date) => {
    expect(validateReservation([], 'ana', { ...input, date })).toMatch('segunda a sexta')
  })

  it('recusa a segunda reserva do mesmo cliente no dia, mesmo em outro horário', () => {
    expect(validateReservation([reservation({ time: '12:00' })], 'ana', input)).toMatch('já tem uma reserva')
  })

  it('ignora reservas canceladas', () => {
    expect(validateReservation([reservation({ status: 'cancelled' })], 'ana', input)).toBeNull()
    expect(validateReservation(fullSlot({ status: 'cancelled' }), 'ana', input)).toBeNull()
  })

  it('recusa um horário lotado e aceita a última vaga', () => {
    expect(validateReservation(fullSlot(), 'ana', input)).toMatch('lotado')
    expect(validateReservation(fullSlot().slice(1), 'ana', input)).toBeNull()
  })

  it('ao editar, não conta a própria reserva', () => {
    expect(validateReservation([reservation({})], 'ana', { ...input, guests: 5 }, 'r1')).toBeNull()
  })

  it('ao editar, também respeita o horário lotado', () => {
    const own = reservation({ id: 'minha', time: '19:00' })
    expect(validateReservation([...fullSlot(), own], 'ana', input, 'minha')).toMatch('lotado')
  })
})

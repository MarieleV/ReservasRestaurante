import { describe, expect, it, vi } from 'vitest'
import {
  formatCpf,
  formatDate,
  formatLongDate,
  formatPhone,
  maskCpf,
  maskPhone,
  plural,
  restaurantDateTime,
  todayStr,
} from '.'

const NBSP = '\u00a0'

describe('todayStr', () => {
  it('usa o dia de São Paulo, não o de UTC', () => {
    vi.useFakeTimers({ now: new Date('2027-03-10T01:30:00Z') }) // 22h30 do dia 9 em São Paulo
    expect(todayStr()).toBe('2027-03-09')
  })
})

describe('formatLongDate', () => {
  it('omite o ano atual e mostra os demais', () => {
    vi.useFakeTimers({ now: new Date('2027-01-15T12:00:00Z') })
    expect(formatLongDate('2027-03-10')).toBe(`Quarta-feira, 10${NBSP}de${NBSP}março`)
    expect(formatLongDate('2028-03-10')).toBe(`Sexta-feira, 10${NBSP}de${NBSP}março de 2028`)
  })
})

describe('restaurantDateTime', () => {
  it('converte o instante da API para o dia e o horário do restaurante', () => {
    expect(restaurantDateTime('2027-03-10T23:30:00.000Z')).toEqual({ date: '2027-03-10', time: '20:30' })
    // 22h em São Paulo já é o dia seguinte em UTC.
    expect(restaurantDateTime('2027-03-11T01:00:00.000Z')).toEqual({ date: '2027-03-10', time: '22:00' })
  })
})

describe('máscaras', () => {
  it.each([
    ['5', '5'],
    ['5299', '529.9'],
    ['5299822', '529.982.2'],
    ['5299822472', '529.982.247-2'],
    ['52998224725999', '529.982.247-25'],
    ['529.982.247-25', '529.982.247-25'],
    ['abc', ''],
  ])('CPF: %s vira %s', (typed, shown) => expect(maskCpf(typed)).toBe(shown))

  it.each([
    ['1', '(1'],
    ['11', '(11'],
    ['119', '(11) 9'],
    ['1198888', '(11) 9888-8'],
    ['1133334444', '(11) 3333-4444'],
    ['11988887777', '(11) 98888-7777'],
    ['(11) 98888-77779', '(11) 98888-7777'],
    ['', ''],
  ])('telefone: %s vira %s', (typed, shown) => expect(maskPhone(typed)).toBe(shown))
})

it('formata CPF e telefone que a API devolve só com números', () => {
  expect(formatCpf('12345678909')).toBe('123.456.789-09')
  expect(formatPhone('11990012345')).toBe('(11) 99001-2345')
  expect(formatPhone('1133334444')).toBe('(11) 3333-4444')
  expect(formatPhone('')).toBe('')
})

it('formata datas curtas e plurais', () => {
  expect(formatDate('2027-03-10')).toBe('10/03/2027')
  expect(plural(1, 'pessoa', 'pessoas')).toBe('1 pessoa')
  expect(plural(2, 'pessoa', 'pessoas')).toBe('2 pessoas')
})

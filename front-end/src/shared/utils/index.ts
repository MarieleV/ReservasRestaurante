import { RESTAURANT_TIME_ZONE } from '@/shared/constants'

/** Onde versões anteriores guardavam dados de exemplo no navegador, inclusive senhas. Hoje tudo vem da API. */
const OLD_LOCAL_KEYS = ['nobre_clients', 'nobre_reservations', 'nobre_clientes_exemplo']

export function forgetOldLocalData() {
  for (const key of OLD_LOCAL_KEYS) localStorage.removeItem(key)
}

const DATE_TIME_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: RESTAURANT_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Um instante da API ("2027-03-10T23:30:00.000Z") no calendário do restaurante: { date: "2027-03-10", time: "20:30" }. */
export function restaurantDateTime(instant: string) {
  const part = Object.fromEntries(DATE_TIME_PARTS.formatToParts(new Date(instant)).map(p => [p.type, p.value]))
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` }
}

export function formatDate(d: string) {
  if (!d) return ''
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

/** Data de hoje (AAAA-MM-DD) no fuso do restaurante. Em UTC, o dia viraria às 21h. */
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: RESTAURANT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** Ex.: "Quarta-feira, 10 de março". Inclui o ano quando não é o atual. */
export function formatLongDate(date: string) {
  const sameYear = date.slice(0, 4) === todayStr().slice(0, 4)
  const text = new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
  })
  // Espaços fixos entre dia e mês, para a linha nunca quebrar em "10 / de março".
  const unbroken = text.replace(/(\d+) de (\S+)/, '$1\u00a0de\u00a0$2')
  return unbroken.charAt(0).toUpperCase() + unbroken.slice(1)
}

/** "12345678909" vira "123.456.789-09". Outros formatos voltam como vieram. */
export function formatCpf(cpf: string) {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
}

/** Depois do próximo render, leva o foco ao primeiro campo com erro, para a pessoa corrigir dali. */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  requestAnimationFrame(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}

export const onlyDigits = (value: string) => value.replace(/\D/g, '')

/** Máscara enquanto se digita: "5299822" vira "529.982.2". Para em 11 números. */
export function maskCpf(value: string) {
  const digits = onlyDigits(value).slice(0, 11)
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)].filter(Boolean).join('.')
  return digits.length > 9 ? `${groups}-${digits.slice(9)}` : groups
}

/** Máscara enquanto se digita: "1198888" vira "(11) 9888-8". Aceita fixo (10 números) e celular (11). */
export function maskPhone(value: string) {
  const digits = onlyDigits(value).slice(0, 11)
  if (digits.length <= 2) return digits && `(${digits}`
  const area = `(${digits.slice(0, 2)}) `
  if (digits.length <= 6) return area + digits.slice(2)
  const split = digits.length === 11 ? 7 : 6
  return `${area}${digits.slice(2, split)}-${digits.slice(split)}`
}

/** "11990012345" vira "(11) 99001-2345"; com 10 números, "(11) 9900-1234". */
export function formatPhone(phone: string) {
  return phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

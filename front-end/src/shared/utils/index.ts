export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

export function formatDate(d: string) {
  if (!d) return ''
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

/** Data de hoje (AAAA-MM-DD) no fuso do restaurante. Em UTC, o dia viraria às 21h. */
export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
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

/** "11990012345" vira "(11) 99001-2345"; com 10 números, "(11) 9900-1234". */
export function formatPhone(phone: string) {
  return phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
}

export function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

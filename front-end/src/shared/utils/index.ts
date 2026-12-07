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

export function monthLabel(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short' })
}

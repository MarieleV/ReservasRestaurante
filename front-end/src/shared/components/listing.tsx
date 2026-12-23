import { useEffect, useState } from 'react'
import { errorMessage } from '@/shared/api/http'
import type { Page } from '@/shared/types'
import { Button } from './ui'
import { ErrorMessage, inputCls } from './form'

/**
 * Roda `then` quando a ação der certo, mesmo que o componente já tenha saído da tela, como a linha
 * de uma reserva confirmada na aba "A confirmar". O TanStack Query não garante os callbacks do
 * `mutate` depois que o componente sai da tela; a promessa do `mutateAsync` sempre se resolve.
 * A falha fica no `error` da mutação, que a tela mostra.
 */
export function afterSuccess(action: Promise<unknown>, then: () => void) {
  action.then(then, () => undefined)
}

/** O valor só muda depois que a pessoa para de digitar, para não pedir uma busca a cada tecla. */
export function useDebounced<T>(value: T, delay = 300) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return settled
}

interface SearchBoxProps {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}

export function SearchBox({ label, placeholder, value, onChange }: SearchBoxProps) {
  return (
    <label className="block grow basis-64">
      <span className="block font-medium mb-1.5">{label}</span>
      <input
        type="search"
        className={inputCls}
        value={value}
        maxLength={100}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
      />
    </label>
  )
}

interface PaginationProps {
  page: Page<unknown>
  onChange: (page: number) => void
}

/** Anterior e próxima, com a posição. Some quando tudo cabe numa página. */
export function Pagination({ page, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(page.total / page.perPage))
  if (pages === 1) return null
  return (
    <nav aria-label="Páginas" className="mt-8 flex items-center gap-4">
      <Button size="sm" variant="secondary" disabled={page.page <= 1} onClick={() => onChange(page.page - 1)}>
        Anterior
      </Button>
      <p aria-live="polite">
        Página {page.page} de {pages}
      </p>
      <Button size="sm" variant="secondary" disabled={page.page >= pages} onClick={() => onChange(page.page + 1)}>
        Próxima
      </Button>
    </nav>
  )
}

interface ListStatusProps {
  pending: boolean
  error: unknown
  /** Pede os dados de novo. */
  onRetry: () => void
  /** O que está carregando, como "as reservas". */
  what?: string
}

/** O que mostrar enquanto os dados não chegaram, ou quando a API falhou. */
export function ListStatus({ pending, error, onRetry, what = 'os dados' }: ListStatusProps) {
  if (error) return <LoadError error={error} onRetry={onRetry} />
  if (pending)
    return (
      <p role="status" className="text-lg text-ink/80">
        Carregando {what}…
      </p>
    )
  return null
}

/** A falha ao carregar, com o motivo e um jeito de tentar de novo. */
export function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="space-y-3 mb-6">
      <ErrorMessage>{errorMessage(error)}</ErrorMessage>
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}

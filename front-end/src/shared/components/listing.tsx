import { useEffect, useState } from 'react'
import { errorMessage } from '@/shared/api/http'
import type { Page } from '@/shared/types'
import { Button } from './ui'
import { ErrorMessage, inputCls } from './form'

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

/** O que mostrar enquanto a lista não chegou, ou quando a API falhou. */
export function ListStatus({ pending, error }: { pending: boolean; error: unknown }) {
  if (pending) return <p className="text-lg text-ink/80">Carregando…</p>
  if (error) return <ErrorMessage>{errorMessage(error)}</ErrorMessage>
  return null
}

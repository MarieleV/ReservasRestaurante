import type { Page } from '@/shared/types'

/** Uma página como a API devolve nas listagens. */
export interface ApiPage<T> {
  itens: T[]
  total: number
  pagina: number
  porPagina: number
}

export function toPage<A, T>(page: ApiPage<A>, convert: (item: A) => T): Page<T> {
  return { items: page.itens.map(convert), total: page.total, page: page.pagina, perPage: page.porPagina }
}

/** Monta a query string sem os filtros vazios. */
export function queryString(params: Record<string, string | number | undefined>) {
  const filled = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  return filled.length ? `?${new URLSearchParams(filled.map(([k, v]) => [k, String(v)]))}` : ''
}

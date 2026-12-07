import type { ReactNode } from 'react'

interface DataTableProps {
  headers: string[]
  isEmpty: boolean
  emptyMessage: string
  children: ReactNode
}

export function DataTable({ headers, isEmpty, emptyMessage, children }: DataTableProps) {
  return (
    <div className="bg-white rounded-2xl border border-brand/10 overflow-hidden shadow-sm">
      {isEmpty ? (
        <div className="text-center py-16 text-ink/40 text-sm">{emptyMessage}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-brand/5 border-b border-brand/10">
              <tr>{headers.map(h => <th key={h} className="px-5 py-4 text-[11px] font-bold text-brand/60 uppercase tracking-widest whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-brand/5">{children}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

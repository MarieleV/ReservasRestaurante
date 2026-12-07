import type { ReactNode } from 'react'
import type { ReservationStatus } from '@/shared/types'

const BUTTON_VARIANTS = {
  primary: 'bg-plum text-white border-plum hover:bg-plum-dark',
  secondary: 'bg-transparent text-plum border-plum/40 hover:border-plum',
  success: 'bg-kale text-white border-kale hover:bg-kale-dark',
  danger: 'bg-transparent text-danger border-danger/40 hover:border-danger',
}

const BUTTON_SIZES = {
  sm: 'h-10 px-3.5',
  md: 'h-12 px-5 text-lg',
}

interface ButtonProps {
  children: ReactNode
  type?: 'button' | 'submit'
  onClick?: () => void
  variant?: keyof typeof BUTTON_VARIANTS
  size?: keyof typeof BUTTON_SIZES
  className?: string
}

export function Button({ children, type = 'button', onClick, variant = 'primary', size = 'md', className = '' }: ButtonProps) {
  return (
    <button type={type} onClick={onClick} className={`rounded-lg border font-semibold whitespace-nowrap transition-colors ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}>
      {children}
    </button>
  )
}

const STATUS: Record<ReservationStatus, { label: string; cls: string }> = {
  pending: { label: 'A confirmar', cls: 'bg-passion text-plum' },
  confirmed: { label: 'Confirmada', cls: 'bg-kale text-white' },
  cancelled: { label: 'Cancelada', cls: 'bg-plum/10 text-plum' },
}

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const { label, cls } = STATUS[status]
  return <span className={`inline-block px-2.5 py-0.5 rounded-md text-sm font-semibold whitespace-nowrap ${cls}`}>{label}</span>
}

interface HeaderProps<T extends string> {
  tabs: { id: T; label: string }[]
  active: T
  onChange: (tab: T) => void
  userName: string
  onLogout: () => void
}

export function Header<T extends string>({ tabs, active, onChange, userName, onLogout }: HeaderProps<T>) {
  return (
    <header className="bg-white">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-wrap items-center gap-x-10">
        <span className="text-3xl font-extrabold tracking-tight py-3">Nobre</span>
        <nav aria-label="Principal" className="order-last sm:order-none w-full sm:w-auto flex gap-6">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              aria-current={active === t.id ? 'page' : undefined}
              onClick={() => onChange(t.id)}
              className={`py-3 sm:py-5 text-lg font-medium border-y-4 border-t-transparent transition-colors ${active === t.id ? 'border-b-guava' : 'border-b-transparent text-plum/75 hover:text-plum'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5 min-w-0">
          <span className="hidden md:block truncate max-w-56">{userName}</span>
          <button type="button" onClick={onLogout} className="py-3 font-semibold underline underline-offset-4 decoration-plum/30 hover:decoration-plum">Sair</button>
        </div>
      </div>
    </header>
  )
}

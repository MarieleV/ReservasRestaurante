import { useState, type ReactNode } from 'react'
import type { ReservationStatus } from '@/shared/types'

const BUTTON_VARIANTS = {
  primary: 'bg-carmine text-white border-carmine hover:bg-carmine-dark',
  secondary: 'bg-transparent text-ink border-ink/40 hover:border-ink',
  success: 'bg-leaf text-white border-leaf hover:bg-leaf-dark',
  /** Saída discreta, como cancelar uma reserva. */
  quiet:
    'bg-transparent text-ink border-transparent underline underline-offset-4 decoration-ink/30 hover:decoration-ink',
  /** Confirma algo que não dá para desfazer. */
  danger: 'bg-ink text-white border-ink hover:bg-ink/85',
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
  /** Enquanto a API responde, para o mesmo pedido não sair duas vezes. */
  disabled?: boolean
}

export function Button({
  children,
  type = 'button',
  onClick,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
}: ButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border font-semibold whitespace-nowrap transition duration-150 active:scale-95 disabled:opacity-60 disabled:active:scale-100 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    >
      {children}
    </button>
  )
}

const STATUS: Record<ReservationStatus, { label: string; cls: string }> = {
  pending: { label: 'A confirmar', cls: 'bg-caramel text-ink' },
  confirmed: { label: 'Confirmada', cls: 'bg-leaf text-white' },
  cancelled: { label: 'Cancelada', cls: 'bg-ink/10 text-ink' },
}

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const [initialStatus] = useState(status)
  const { label, cls } = STATUS[status]
  // O "carimbo" só aparece quando a situação muda na frente da pessoa, não ao abrir a lista.
  const stamp = status === initialStatus ? '' : 'animate-stamp'
  return (
    <span
      key={status}
      className={`inline-block px-2.5 py-0.5 rounded-md text-sm font-semibold whitespace-nowrap ${cls} ${stamp}`}
    >
      {label}
    </span>
  )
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
        <span className="text-3xl font-extrabold tracking-tight py-3 text-carmine">Nobre</span>
        <nav aria-label="Principal" className="order-last sm:order-none w-full sm:w-auto flex gap-6">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              aria-current={active === t.id ? 'page' : undefined}
              onClick={() => onChange(t.id)}
              className={`relative py-4 sm:py-6 text-lg font-medium transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:bg-carmine after:origin-left after:transition-transform after:duration-300 ${active === t.id ? '' : 'text-ink/75 hover:text-ink after:scale-x-0'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5 min-w-0">
          <span className="hidden md:block truncate max-w-56">{userName}</span>
          <button
            type="button"
            onClick={onLogout}
            className="py-3 font-semibold underline underline-offset-4 decoration-ink/30 hover:decoration-ink"
          >
            Sair
          </button>
        </div>
      </div>
    </header>
  )
}

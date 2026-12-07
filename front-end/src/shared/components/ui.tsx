import type { ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import type { ReservationStatus } from '@/shared/types'

export function Button({
  children,
  type = 'button',
  onClick,
  disabled,
  variant = 'primary',
  size = 'md',
  className = '',
}: {
  children: ReactNode
  type?: 'button' | 'submit'
  onClick?: () => void
  disabled?: boolean
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'ghost'
  size?: 'sm' | 'md'
  className?: string
}) {
  const base = "font-semibold rounded-xl transition-all duration-300 flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
  const variants = {
    primary: "bg-brand text-cream hover:bg-brand-dark hover:shadow-lg hover:shadow-brand/20 border border-transparent",
    secondary: "bg-sand text-ink hover:bg-sand-dark border border-transparent",
    success: "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100",
    danger: "bg-red-50 text-red-600 border border-red-200 hover:bg-red-100",
    ghost: "bg-transparent text-brand hover:bg-brand/10 border border-brand/20",
  }
  const sizes = {
    sm: "py-1.5 px-3 text-xs",
    md: "w-full py-3 px-6 text-sm",
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </button>
  )
}

export function StatusBadge({ status }: { status: ReservationStatus }) {
  const map: Record<ReservationStatus, { label: string; cls: string }> = {
    pending: { label: 'Pendente', cls: 'bg-amber-100/50 text-amber-700 border-amber-200/50' },
    confirmed: { label: 'Confirmada', cls: 'bg-emerald-100/50 text-emerald-700 border-emerald-200/50' },
    cancelled: { label: 'Cancelada', cls: 'bg-red-100/50 text-red-600 border-red-200/50' },
  }
  const { label, cls } = map[status]
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${cls}`}>
      {label}
    </span>
  )
}

export function NavBar({
  isAdmin,
  userName,
  onLogout,
}: {
  isAdmin?: boolean
  userName?: string
  onLogout: () => void
}) {
  return (
    <nav className="bg-brand text-cream shadow-md relative z-20">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-cream text-2xl tracking-widest font-serif italic">
            Nobre
          </span>
          {isAdmin && (
            <span className="hidden sm:block text-cream/40 text-[10px] uppercase tracking-[0.2em] bg-brand-dark px-2 py-1 rounded">
              Admin
            </span>
          )}
        </div>
        <div className="flex items-center gap-6">
          {userName && <span className="hidden sm:block text-cream/70 text-sm font-medium">{userName}</span>}
          <button type="button" onClick={onLogout} className="flex items-center gap-2 text-xs font-semibold text-cream/60 hover:text-cream transition-colors">
            Sair <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  )
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string }[]
  active: T
  onChange: (t: T) => void
}) {
  return (
    <div className="flex gap-4 border-b border-brand/10">
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`pb-3 px-1 text-sm font-semibold transition-all duration-300 border-b-2 ${
            active === t.id
              ? 'border-brand text-brand'
              : 'border-transparent text-ink/40 hover:text-ink/70'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

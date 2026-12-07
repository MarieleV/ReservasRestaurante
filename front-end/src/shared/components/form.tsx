import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export const inputCls =
  'w-full px-4 py-3 rounded-xl border border-brand/20 bg-white/60 text-ink text-sm focus:bg-white focus:outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 transition-all duration-300 placeholder:text-ink/30'

interface FieldProps {
  label: ReactNode
  icon?: LucideIcon
  children: ReactNode
}

/** O `<label>` envolve o campo, então clicar no texto foca o campo e leitores de tela o anunciam. */
export function Field({ label, icon: Icon, children }: FieldProps) {
  return (
    <label className="block">
      <span className="block text-[11px] font-semibold text-brand/70 uppercase tracking-[0.15em] mb-2 pl-1">{label}</span>
      <span className="block relative">
        {Icon && <Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-brand/40" />}
        {children}
      </span>
    </label>
  )
}

type InputProps = Omit<ComponentProps<'input'>, 'className'> & Pick<FieldProps, 'label' | 'icon'>

export function Input({ label, icon, ...props }: InputProps) {
  return (
    <Field label={label} icon={icon}>
      <input className={`${inputCls} ${icon ? 'pl-12' : ''}`} {...props} />
    </Field>
  )
}

export function ErrorMessage({ children }: { children: string }) {
  if (!children) return null
  return <p role="alert" className="text-sm text-red-600 bg-red-50/50 border border-red-200 rounded-xl px-4 py-3">{children}</p>
}

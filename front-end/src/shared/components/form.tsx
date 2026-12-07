import type { ComponentProps, ReactNode } from 'react'

export const labelCls = 'block font-medium mb-1.5'
export const inputCls =
  'scroll-mt-36 w-full h-12 px-3.5 rounded-lg border border-plum/50 bg-white text-plum placeholder:text-plum/65 focus:outline-3 focus:outline-offset-0 focus:outline-guava focus:border-plum'

/** O `<label>` envolve o campo, então clicar no texto foca o campo e leitores de tela o anunciam. */
export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  )
}

type InputProps = Omit<ComponentProps<'input'>, 'className'> & { label: ReactNode }

export function Input({ label, ...props }: InputProps) {
  return (
    <Field label={label}>
      <input className={inputCls} {...props} />
    </Field>
  )
}

export function ErrorMessage({ children }: { children: string }) {
  if (!children) return null
  return <p role="alert" className="font-medium text-danger border-l-4 border-danger pl-3 py-1">{children}</p>
}

import { useId, type ComponentProps, type ReactNode } from 'react'

export const labelCls = 'block font-medium mb-1.5'
export const inputCls =
  'scroll-mt-36 w-full h-12 px-3.5 rounded-lg border border-ink/50 bg-white text-ink placeholder:text-ink/65 focus:outline-3 focus:outline-offset-0 focus:outline-caramel focus:border-ink aria-invalid:border-alert aria-invalid:border-2'

/** O motivo de um campo recusado, logo abaixo dele. */
export function FieldError({ id, children }: { id?: string; children?: string }) {
  if (!children) return null
  return (
    <span id={id} className="mt-1.5 block font-medium text-alert">
      {children}
    </span>
  )
}

interface FieldProps {
  label: ReactNode
  children: ReactNode
  error?: string
  errorId?: string
}

/**
 * O `<label>` envolve o campo, então clicar no texto foca o campo e leitores de tela o anunciam. O erro
 * fica fora dele, para não entrar no nome do campo: chega pelo `aria-describedby`.
 */
export function Field({ label, children, error, errorId }: FieldProps) {
  return (
    <div>
      <label className="block">
        <span className={labelCls}>{label}</span>
        {children}
      </label>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  )
}

/** Os atributos que ligam um campo à mensagem de erro dele, para leitores de tela. */
export function useFieldError(error: string | undefined) {
  const id = useId()
  return {
    errorId: id,
    a11y: error ? { 'aria-invalid': true as const, 'aria-describedby': id } : {},
  }
}

type InputProps = Omit<ComponentProps<'input'>, 'className'> & { label: ReactNode; error?: string }

export function Input({ label, error, ...props }: InputProps) {
  const { errorId, a11y } = useFieldError(error)
  return (
    <Field label={label} error={error} errorId={errorId}>
      <input className={inputCls} {...a11y} {...props} />
    </Field>
  )
}

/** Erro geral do formulário, que não é de um campo só. */
export function ErrorMessage({ children }: { children: string }) {
  if (!children) return null
  return (
    <p role="alert" className="animate-nudge font-medium text-alert border-l-4 border-alert pl-3 py-1">
      {children}
    </p>
  )
}

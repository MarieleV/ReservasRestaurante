import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'

interface FormPageProps {
  title: string
  backLabel: string
  onBack: () => void
  children: ReactNode
}

/** Página com um formulário centralizado e link para voltar. */
export function FormPage({ title, backLabel, onBack, children }: FormPageProps) {
  return (
    <div className="min-h-screen bg-cream flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-lg">
        <button type="button" onClick={onBack} className="flex items-center gap-2 text-sm font-semibold text-ink/50 hover:text-ink mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </button>
        <div className="mb-8">
          <div className="text-accent text-[11px] tracking-[0.4em] font-bold uppercase mb-2">Restaurante Nobre</div>
          <h2 className="text-4xl text-ink font-semibold font-serif">{title}</h2>
        </div>
        <div className="bg-white rounded-3xl border border-brand/10 p-8 shadow-xl shadow-brand/5">{children}</div>
      </div>
    </div>
  )
}

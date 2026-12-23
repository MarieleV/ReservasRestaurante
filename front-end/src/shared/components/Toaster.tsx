import { X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext } from './toastContext'

interface Toast {
  id: number
  message: string
}

/** Quanto tempo cada aviso fica na tela. */
const DURATION = 6000

/**
 * Avisos de ação concluída, no canto da tela. A região é `role="status"`, então leitores de tela
 * anunciam cada aviso sem tirar o foco de onde a pessoa está.
 */
export function Toaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setToasts(list => list.filter(t => t.id !== id)), [])
  const notify = useCallback((message: string) => {
    const id = nextId.current++
    // Só os três mais recentes: uma fila longa esconderia a tela.
    setToasts(list => [...list.slice(-2), { id, message }])
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="fixed z-50 bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:bottom-6 flex flex-col gap-2 sm:w-96"
      >
        {toasts.map(t => (
          <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), DURATION)
    return () => clearTimeout(timer)
  }, [toast.id, onDismiss])

  return (
    <div className="animate-toast flex items-start gap-3 rounded-xl bg-ink text-white pl-4 pr-2 py-3 shadow-lg">
      <p className="flex-1 py-1 font-medium">{toast.message}</p>
      <button
        type="button"
        aria-label="Fechar aviso"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 grid place-items-center size-9 rounded-lg hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
      >
        <X aria-hidden size={18} />
      </button>
    </div>
  )
}

import { createContext, useContext } from 'react'

/** Avisa que uma ação terminou bem, como "Reserva cancelada". */
export type Notify = (message: string) => void

export const ToastContext = createContext<Notify>(() => undefined)

export const useToast = () => useContext(ToastContext)

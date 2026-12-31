import { createContext } from 'react'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
  action?: ToastAction
}

export interface ToastContextValue {
  show: (message: string, options?: { tone?: ToastTone; action?: ToastAction; durationMs?: number }) => void
  dismiss: (id: number) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

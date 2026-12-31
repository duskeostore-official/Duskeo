import { useRef, type ReactNode } from 'react'
import { useOverlayFocus } from '../../hooks/useOverlayFocus'
import './Drawer.css'

interface DrawerProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** small = account / sign-in form; large = bag. */
  size?: 'small' | 'large'
}

/** Centered pop-up panel with a dimmed backdrop (bag, account). Fits the screen on phones. */
export function Drawer({ open, title, onClose, children, size = 'small' }: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  useOverlayFocus(open, panelRef, onClose)

  return (
    <div
      className={`shade${open ? ' open' : ''}`}
      aria-hidden={!open}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        className={`drawer is-${size}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="drawer-head">
          <strong>{title}</strong>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </div>
  )
}

import { useRef, type ReactNode } from 'react'
import { useOverlayFocus } from '../../hooks/useOverlayFocus'
import './BottomSheet.css'

interface BottomSheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  className?: string
}

/** Mobile panel that slides up from the bottom of the screen. */
export function BottomSheet({ open, title, onClose, children, footer, className }: BottomSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  useOverlayFocus(open, panelRef, onClose)

  return (
    <div
      className={`sheet${open ? ' open' : ''}${className ? ` ${className}` : ''}`}
      aria-hidden={!open}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <div className="sheet-head">
          <strong>{title}</strong>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>
  )
}

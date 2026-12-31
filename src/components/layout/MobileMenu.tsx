import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { ROUTES } from '../../constants/routes'
import { useOverlayFocus } from '../../hooks/useOverlayFocus'
import { AccountSections } from '../account/AccountSections'
import './MobileMenu.css'

interface MobileMenuProps {
  open: boolean
  womenActive: boolean
  onClose: () => void
  onOpenProfile: () => void
}

/** Phone menu (☰): slides in from the left with the account sections stacked vertically. */
export function MobileMenu({ open, womenActive, onClose, onOpenProfile }: MobileMenuProps) {
  const panelRef = useRef<HTMLElement>(null)
  useOverlayFocus(open, panelRef, onClose)

  const signIn = () => {
    onClose()
    onOpenProfile()
  }

  return createPortal(
    <div className={`mmenu${open ? ' open' : ''}`} aria-hidden={!open} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside ref={panelRef} className="mmenu-panel" role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1}>
        <div className="mmenu-head">
          <strong>MENU</strong>
          <button type="button" className="mmenu-close" aria-label="Close menu" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="mmenu-body">
          <nav className="mmenu-store-switch" aria-label="Shop by collection">
            <a href={ROUTES.top} onClick={onClose} aria-current={!womenActive ? 'page' : undefined}>MEN</a>
            <a href={ROUTES.women} onClick={onClose} aria-current={womenActive ? 'page' : undefined}>WOMEN</a>
          </nav>
          <AccountSections onSignIn={signIn} onNavigate={onClose} />
        </div>
      </aside>
    </div>,
    document.body,
  )
}

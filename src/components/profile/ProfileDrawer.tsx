import { useEffect, useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { useCatalog } from '../../context/catalog/useCatalog'
import { useProductModal } from '../../context/productModal/useProductModal'
import { useWishlist } from '../../context/wishlist/useWishlist'
import { supabase } from '../../lib/supabase'
import { rupees } from '../../utils/format'
import { AccountSections } from '../account/AccountSections'
import { Drawer } from '../common/Drawer'
import './ProfileDrawer.css'

interface ProfileDrawerProps {
  open: boolean
  onClose: () => void
}

export function ProfileDrawer({ open, onClose }: ProfileDrawerProps) {
  const [user, setUser] = useState<User | null>(null)
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const wishlist = useWishlist()
  const catalog = useCatalog()
  const modal = useProductModal()
  const savedProducts = wishlist.slugs
    .map((slug) => catalog.findProduct(slug))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUser(data.user))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (!session) setPassword('')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const handleClose = () => {
    setPassword('')
    setStatus('')
    onClose()
  }

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next)
    setPassword('')
    setStatus('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setStatus('')

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setStatus('Enter your full name.')
        setBusy(false)
        return
      }
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } },
      })
      if (error) {
        setStatus(error.message)
      } else {
        setPassword('')
        setStatus('Account created. Check your email if confirmation is required.')
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) {
        setStatus(error.message)
      } else {
        setPassword('')
        setStatus('')
      }
    }
    setBusy(false)
  }

  return (
    <Drawer open={open} title="YOUR ACCOUNT" onClose={handleClose} size="small">
      {user ? (
        <>
          <AccountSections onNavigate={handleClose} />
          {savedProducts.length > 0 && (
            <section className="profile-saved" aria-label="Saved items">
              <strong className="profile-saved-title">SAVED ({savedProducts.length})</strong>
              <ul className="profile-saved-list">
                {savedProducts.map((product) => (
                  <li key={product.slug}>
                    <button
                      type="button"
                      className="profile-saved-open"
                      onClick={() => {
                        handleClose()
                        modal.open(product.slug)
                      }}
                    >
                      {product.photos[0] && <img src={product.photos[0].src} alt={product.cardAlt} />}
                      <span>
                        <b>{product.name}</b>
                        <small>{rupees(product.price)}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="profile-saved-remove"
                      aria-label={`Remove ${product.name} from saved`}
                      onClick={() => wishlist.remove(product.slug)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          <p className="small-note">Sign in to your DUSKEO account to track orders and manage addresses.</p>
          <div className="profile-auth-tabs" role="tablist" aria-label="Account options">
            <button
              role="tab"
              aria-selected={mode === 'signin'}
              className={mode === 'signin' ? 'active' : ''}
              type="button"
              onClick={() => switchMode('signin')}
            >
              SIGN IN
            </button>
            <button
              role="tab"
              aria-selected={mode === 'signup'}
              className={mode === 'signup' ? 'active' : ''}
              type="button"
              onClick={() => switchMode('signup')}
            >
              CREATE ACCOUNT
            </button>
          </div>
          <form className="profile-auth-form" onSubmit={submit} role="tabpanel">
            {mode === 'signup' && (
              <input
                type="text"
                aria-label="Full name"
                autoComplete="name"
                placeholder="Full name"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
              />
            )}
            <input
              type="email"
              aria-label="Email address"
              autoComplete="email"
              placeholder="Email address"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <input
              type="password"
              aria-label="Password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder="Password"
              minLength={mode === 'signup' ? 8 : undefined}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button className="outline" type="submit" disabled={busy}>
              {busy ? 'PLEASE WAIT…' : mode === 'signin' ? 'SIGN IN' : 'CREATE ACCOUNT'}
            </button>
          </form>
          {status && (
            <p className="small-note" aria-live="polite" style={{ color: status.includes('created') ? 'var(--c-success)' : 'var(--c-error)' }}>
              {status}
            </p>
          )}
          {savedProducts.length > 0 && (
            <section className="profile-saved" aria-label="Saved items">
              <strong className="profile-saved-title">SAVED ({savedProducts.length})</strong>
              <ul className="profile-saved-list">
                {savedProducts.map((product) => (
                  <li key={product.slug}>
                    <button
                      type="button"
                      className="profile-saved-open"
                      onClick={() => {
                        handleClose()
                        modal.open(product.slug)
                      }}
                    >
                      {product.photos[0] && <img src={product.photos[0].src} alt={product.cardAlt} />}
                      <span>
                        <b>{product.name}</b>
                        <small>{rupees(product.price)}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="profile-saved-remove"
                      aria-label={`Remove ${product.name} from saved`}
                      onClick={() => wishlist.remove(product.slug)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Drawer>
  )
}

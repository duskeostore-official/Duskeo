import { useCallback, useState } from 'react'
import logo from '../../assets/images/brand/new-logo.webp'
import { ROUTES } from '../../constants/routes'
import { FREE_SHIPPING_THRESHOLD } from '../../constants/site'
import { SHOW_THEME_TOGGLE } from '../../constants/theme'
import { useCart } from '../../context/cart/useCart'
import { useWishlist } from '../../context/wishlist/useWishlist'
import { rupees } from '../../utils/format'
import { CartIcon, HeartIcon, ProfileIcon, SearchIcon } from '../common/Icons'
import { ThemeToggle } from '../theme/ThemeToggle'
import { MobileMenu } from './MobileMenu'
import './Header.css'

interface HeaderProps {
  womenActive: boolean
  onOpenProfile: () => void
}

export function Header({ womenActive, onOpenProfile }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const cart = useCart()
  const wishlist = useWishlist()

  return (
    <>
      <div className="promo-bar" role="region" aria-label="Store announcements">
        <span>FREE SHIPPING ON ORDERS OVER {rupees(FREE_SHIPPING_THRESHOLD)}</span>
        <span className="promo-sep" aria-hidden="true">·</span>
        <a href={ROUTES.customDesign}>CUSTOM DESIGN STUDIO</a>
      </div>
      <header className="header">
        <div className="leftnav">
          <button
            type="button"
            className="menu-toggle"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            ☰
          </button>
          <nav className="nav" aria-label="Primary">
            <a href={ROUTES.collection}>SHOP</a>
          </nav>
          <nav className={`store-switch${womenActive ? ' women-active' : ''}`} aria-label="Shop by collection">
            <a href={ROUTES.top} aria-current={!womenActive ? 'page' : undefined}>MEN</a>
            <a href={ROUTES.women} aria-current={womenActive ? 'page' : undefined}>WOMEN</a>
          </nav>
        </div>
        <MobileMenu open={menuOpen} womenActive={womenActive} onClose={closeMenu} onOpenProfile={onOpenProfile} />

        <a aria-label="DUSKEO home" href={ROUTES.top}>
          <img className="logo" src={logo} alt="DUSKEO official logo" fetchPriority="high" decoding="async" />
        </a>

        <nav className="nav right" aria-label="Utilities">
          <a className="story-link" href={ROUTES.ourStory}>
            OUR STORY
          </a>
          <a className="contact-link" href={ROUTES.footer}>
            CONTACT
          </a>
          {SHOW_THEME_TOGGLE && <ThemeToggle />}
          <a
            className="header-icon search-icon"
            href={ROUTES.search}
            aria-label="Search products"
            title="Search products"
          >
            <SearchIcon />
          </a>
          <button
            type="button"
            className="header-icon wishlist-btn"
            aria-label={`Saved items (${wishlist.count})`}
            title="Saved items"
            onClick={onOpenProfile}
          >
            <HeartIcon filled={wishlist.count > 0} />
            {wishlist.count > 0 && <span className="bag-count">{wishlist.count}</span>}
          </button>
          <button
            type="button"
            className="header-icon profile-btn"
            aria-label="Profile"
            title="Profile"
            onClick={onOpenProfile}
          >
            <ProfileIcon />
          </button>
          <button
            type="button"
            className="header-icon cart-btn"
            aria-label={`Shopping cart (${cart.count} items)`}
            title="Shopping cart"
            onClick={cart.open}
          >
            <CartIcon />
            <span className="bag-count">{cart.count}</span>
          </button>
        </nav>
      </header>
    </>
  )
}

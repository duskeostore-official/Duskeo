import { useEffect, useRef, useState, type FormEvent } from 'react'
import { HeartIcon, RefreshIcon, ShareIcon, ShieldIcon, TruckIcon } from '../../../components/common/Icons'
import { ROUTES } from '../../../constants/routes'
import { ADDED_FEEDBACK_MS, FREE_SHIPPING_THRESHOLD, SIZES } from '../../../constants/site'
import { STORAGE_KEYS } from '../../../constants/storage'
import { useAccount } from '../../../context/account/useAccount'
import { useCart } from '../../../context/cart/useCart'
import { useInventory } from '../../../context/inventory/useInventory'
import { useToast } from '../../../context/toast/useToast'
import { useWishlist } from '../../../context/wishlist/useWishlist'
import { productHref } from '../../../data/products'
import { CARE_CONFIRM_NOTE, CARE_INSTRUCTIONS, PRODUCT_FOOTNOTE } from '../../../data/sizeGuide'
import { supabase } from '../../../lib/supabase'
import type { Product, Size } from '../../../types'
import { rupees } from '../../../utils/format'
import { readString, writeString } from '../../../utils/storage'
import { NotifyStockForm } from './NotifyStockForm'
import { ProductGallery } from './ProductGallery'
import { SizeGuide } from './SizeGuide'
import { SizeSelector } from './SizeSelector'
import './ProductDetails.css'

const PIN_PATTERN = /^[1-9][0-9]{5}$/

interface DeliveryCheck {
  deliverable: boolean
  cod_available?: boolean
  delivery_days?: number | null
  city?: string | null
}

interface ProductDetailsProps {
  product: Product
  showCollectionLink?: boolean
}

export function ProductDetails({ product, showCollectionLink = true }: ProductDetailsProps) {
  const cart = useCart()
  const inventory = useInventory()
  const wishlist = useWishlist()
  const toast = useToast()
  const defaultPin = useAccount().defaultAddress?.pincode

  // Default to the first available size once stock loads; remember explicit user pick.
  const [pickedSize, setPickedSize] = useState<Size | null>(null)
  const firstAvailable = inventory.ready
    ? SIZES.find((s) => inventory.quantity(product.name, s) > 0) ?? 'S'
    : 'S'
  const size: Size = pickedSize ?? firstAvailable

  const [quantity, setQuantity] = useState(1)
  const [justAdded, setJustAdded] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [pin, setPin] = useState(() => defaultPin ?? readString(STORAGE_KEYS.pincode) ?? '')
  const [delivery, setDelivery] = useState<DeliveryCheck | null>(null)
  const [checkingPin, setCheckingPin] = useState(false)
  const [pinError, setPinError] = useState('')
  const timer = useRef<number | undefined>(undefined)

  const qty = inventory.quantity(product.name, size)
  const soldOut = inventory.ready && qty < 1
  const lowStock = inventory.ready && qty > 0 && qty < 5
  const maxForSize = cart.maxQtyFor(product.name, size)
  const saved = wishlist.isSaved(product.slug)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const selectSize = (next: Size) => {
    setPickedSize(next)
    setQuantity(1)
    setActionMessage('')
  }

  const addToBag = () => {
    if (soldOut) return
    const result = cart.add(product.name, size, product.price, quantity)
    if (!result.ok) {
      const msg =
        result.reason === 'stock'
          ? `Only ${result.maxQty ?? 0} available in size ${size}.`
          : `You already have the maximum (${result.maxQty ?? 10}) of size ${size} in your bag.`
      setActionMessage(msg)
      toast.show(msg, { tone: 'error' })
      return
    }
    setActionMessage('')
    setJustAdded(true)
    toast.show(`Added ${quantity} × ${product.name} (${size}) to bag`, {
      tone: 'success',
      action: { label: 'VIEW BAG', onClick: cart.open },
    })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setJustAdded(false), ADDED_FEEDBACK_MS)
  }

  const shareProduct = async () => {
    const shareUrl = `${window.location.origin}/${productHref(product.slug)}`
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url: shareUrl })
        return
      }
      await navigator.clipboard.writeText(shareUrl)
      toast.show('Product link copied!', { tone: 'success' })
    } catch {
      toast.show('Could not copy link.', { tone: 'error' })
    }
  }

  const checkDelivery = async (event: FormEvent) => {
    event.preventDefault()
    if (!PIN_PATTERN.test(pin)) {
      setDelivery(null)
      setPinError('Enter a valid 6-digit PIN code.')
      return
    }
    setCheckingPin(true)
    setPinError('')
    const { data, error } = await supabase.rpc('check_delivery', { p_slug: product.slug, p_pincode: pin })
    setCheckingPin(false)
    if (error || !data) {
      setPinError('Could not check delivery right now.')
      return
    }
    writeString(STORAGE_KEYS.pincode, pin)
    setDelivery(data as DeliveryCheck)
  }

  const addLabel = soldOut ? 'SOLD OUT' : justAdded ? 'ADDED ✓' : `ADD TO BAG — ${rupees(product.price * quantity)}`

  return (
    <div className="product-detail-grid">
      <ProductGallery product={product} />

      <section className="product-detail-info">
        <div className="product-detail-head-row">
          <p className="product-detail-kicker">{product.kicker}</p>
          <span className="product-detail-theme-chip">{product.theme.toUpperCase()}</span>
        </div>
        <h1>{product.name}</h1>
        <p className="product-detail-price">
          {rupees(product.price)} <span>Inclusive of taxes</span>
        </p>
        <p className="product-detail-description">{product.description}</p>

        {product.specs.map((spec, i) => (
          <div className="product-detail-meta" key={`${spec.label}-${i}`}>
            <span>{spec.label}</span>
            <strong>{spec.value}</strong>
          </div>
        ))}

        <SizeSelector
          selected={size}
          onSelect={selectSize}
          isAvailable={(s) => !inventory.ready || inventory.quantity(product.name, s) > 0}
        />
        <p className="product-size-note">Selected size: {size} · Relaxed oversized fit</p>
        <p className={`product-stock-status${lowStock ? ' is-low-stock' : soldOut ? ' is-low-stock' : ''}`} aria-live="polite">
          {!inventory.ready
            ? inventory.error
              ? 'STOCK UNAVAILABLE RIGHT NOW'
              : 'CHECKING AVAILABILITY…'
            : soldOut
              ? `SOLD OUT — ${size}`
              : lowStock
                ? `HURRY — ONLY ${qty} LEFT IN SIZE ${size}`
                : `${qty} IN STOCK`}
        </p>

        <SizeGuide />

        {!soldOut && (
          <div className="product-qty-row">
            <span>QUANTITY</span>
            <div className="product-qty-stepper">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              >
                −
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={quantity >= Math.max(1, maxForSize)}
                onClick={() => setQuantity((q) => Math.min(Math.max(1, maxForSize), q + 1))}
              >
                +
              </button>
            </div>
          </div>
        )}

        <div className="product-cta-row">
          <button type="button" className="add product-detail-add" disabled={soldOut} onClick={addToBag}>
            {addLabel}
          </button>
          <button
            type="button"
            className={`product-icon-action${saved ? ' is-saved' : ''}`}
            aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            aria-pressed={saved}
            onClick={() => wishlist.toggle(product.slug, product.name)}
          >
            <HeartIcon filled={saved} />
          </button>
          <button
            type="button"
            className="product-icon-action"
            aria-label={`Share ${product.name}`}
            onClick={() => void shareProduct()}
          >
            <ShareIcon />
          </button>
        </div>

        {actionMessage && (
          <p className="product-action-msg" role="alert">
            {actionMessage}
          </p>
        )}

        <NotifyStockForm product={product.name} size={size} visible={soldOut} />

        <form className="product-pin-check" onSubmit={checkDelivery}>
          <label htmlFor={`pd-pin-${product.slug}`}>CHECK DELIVERY</label>
          <div className="product-pin-row">
            <input
              id={`pd-pin-${product.slug}`}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={6}
              placeholder="Enter 6-digit PIN"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                setPinError('')
                setDelivery(null)
              }}
            />
            <button type="submit" disabled={checkingPin}>
              {checkingPin ? '…' : 'CHECK'}
            </button>
          </div>
          {pinError && <p className="product-pin-note is-error" role="status">{pinError}</p>}
          {delivery && (
            <p className={`product-pin-note${delivery.deliverable ? ' is-ok' : ' is-error'}`} role="status">
              {delivery.deliverable
                ? `Delivers to ${pin}${delivery.city ? ` (${delivery.city})` : ''}${delivery.delivery_days ? ` in ~${delivery.delivery_days} days` : ''}${delivery.cod_available ? ' · COD available' : ''}`
                : `Sorry, we don't deliver to ${pin} yet.`}
            </p>
          )}
        </form>

        <ul className="product-trust-strip" aria-label="Shopping benefits">
          <li>
            <TruckIcon />
            <span>Free shipping over {rupees(FREE_SHIPPING_THRESHOLD)}</span>
          </li>
          <li>
            <RefreshIcon />
            <span>Easy 7-day size exchange</span>
          </li>
          <li>
            <ShieldIcon />
            <span>Secure PayU checkout</span>
          </li>
        </ul>

        <div className="duskeo-care-block">
          <h3>CARE INSTRUCTIONS</h3>
          <p>{CARE_INSTRUCTIONS}</p>
          <p className="duskeo-confirm-note">{CARE_CONFIRM_NOTE}</p>
        </div>
        {showCollectionLink && (
          <div className="duskeo-related">
            <h3>EXPLORE MORE</h3>
            <a href={ROUTES.collection}>BACK TO THE DUSKEO COLLECTION →</a>
          </div>
        )}
        <p className="product-detail-footnote">{PRODUCT_FOOTNOTE}</p>
      </section>

      {showCollectionLink && !soldOut && (
        <div className="product-sticky-bar" aria-label="Quick add bar">
          <div>
            <strong>{product.name}</strong>
            <span>{rupees(product.price)} · Size {size}</span>
          </div>
          <button type="button" className="add" onClick={addToBag}>
            {justAdded ? 'ADDED ✓' : 'ADD TO BAG'}
          </button>
        </div>
      )}
    </div>
  )
}

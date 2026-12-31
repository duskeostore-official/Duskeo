import { useEffect, useState, type FormEvent } from 'react'
import { ROUTES } from '../../constants/routes'
import { FREE_SHIPPING_THRESHOLD, SIZES, STANDARD_SHIPPING_FEE } from '../../constants/site'
import { useAccount } from '../../context/account/useAccount'
import { useCart } from '../../context/cart/useCart'
import { useCatalog } from '../../context/catalog/useCatalog'
import { useInventory } from '../../context/inventory/useInventory'
import { useProductModal } from '../../context/productModal/useProductModal'
import { useToast } from '../../context/toast/useToast'
import { useWishlist } from '../../context/wishlist/useWishlist'
import { productHref } from '../../data/products'
import { supabase } from '../../lib/supabase'
import { isValidHttpsUrl } from '../../lib/url'
import type { CartItem, Size } from '../../types'
import { rupees } from '../../utils/format'
import { Drawer } from '../common/Drawer'
import './CartDrawer.css'

interface PayUCheckout {
  actionUrl: string
  fields: Record<string, string>
}

interface CreatedOrder {
  order_id: number
}

const CHECKOUT_ITEMS_KEY = 'duskeo-payu-checkout-items'

export function CartDrawer({ onOpenProfile }: { onOpenProfile: () => void }) {
  const cart = useCart()
  const account = useAccount()
  const catalog = useCatalog()
  const inventory = useInventory()
  const modal = useProductModal()
  const wishlist = useWishlist()
  const toast = useToast()

  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [addressId, setAddressId] = useState('')
  const [checkoutStatus, setCheckoutStatus] = useState('')
  const [checkoutBusy, setCheckoutBusy] = useState(false)

  // Reset checkoutBusy when browser restores page from bfcache (Back from PayU).
  useEffect(() => {
    const onPageShow = () => setCheckoutBusy(false)
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  // Close checkout step if bag empties.
  const showCheckout = checkoutOpen && cart.items.length > 0

  const productOf = (name: string) => catalog.products.find((p) => p.name === name)
  const selectedAddressId =
    account.addresses.some((a) => String(a.id) === addressId)
      ? addressId
      : String(account.defaultAddress?.id ?? account.addresses[0]?.id ?? '')

  const qualifiesFreeShipping = cart.subtotal >= FREE_SHIPPING_THRESHOLD
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - cart.subtotal)
  const shippingProgress = Math.min(100, Math.round((cart.subtotal / FREE_SHIPPING_THRESHOLD) * 100))
  const estimatedShipping = cart.items.length === 0 || qualifiesFreeShipping ? 0 : STANDARD_SHIPPING_FEE
  const estimatedTotal = cart.subtotal + estimatedShipping

  const closeCart = () => {
    cart.close()
    setCheckoutOpen(false)
    setCheckoutStatus('')
  }

  const saveForLater = (item: CartItem) => {
    const product = productOf(item.product)
    if (product && !wishlist.isSaved(product.slug)) {
      wishlist.toggle(product.slug, product.name)
    }
    cart.remove(item.name)
    toast.show(`Moved ${item.product} to saved items.`, { tone: 'info' })
  }

  const startCheckout = async (event: FormEvent) => {
    event.preventDefault()
    if (!account.userId) {
      setCheckoutStatus('Sign in to place your order.')
      return
    }
    if (!cart.items.length) {
      setCheckoutStatus('Your bag is empty.')
      return
    }
    if (!selectedAddressId) {
      setCheckoutStatus('Add a delivery address before checkout.')
      return
    }

    setCheckoutBusy(true)
    setCheckoutStatus('')
    const savedItems: CartItem[] = cart.items.map((item) => ({ ...item }))
    let orderId: number | null = null
    let recoverOrder = false

    try {
      const { data, error } = await supabase.rpc('place_order', {
        p_address_id: Number(selectedAddressId),
        p_payment_method: 'upi',
        p_coupon_code: null,
        p_use_store_credit: false,
      })
      if (error) throw new Error(error.message)
      const order = (data as CreatedOrder[] | null)?.[0]
      if (!order?.order_id) throw new Error('The order could not be created. Please try again.')
      orderId = order.order_id
      recoverOrder = true

      try {
        sessionStorage.setItem(CHECKOUT_ITEMS_KEY, JSON.stringify(savedItems))
      } catch {
        throw new Error('Your browser could not save the bag for payment recovery. Please allow session storage and try again.')
      }

      const { data: checkout, error: paymentError } = await supabase.functions.invoke<PayUCheckout>(
        'payu-hosted-checkout',
        { body: { orderId } },
      )
      if (paymentError) throw new Error(paymentError.message)
      if (!checkout?.actionUrl || !checkout.fields || !isValidHttpsUrl(checkout.actionUrl)) {
        throw new Error('PayU returned an invalid checkout response. Please try again.')
      }

      const form = document.createElement('form')
      form.method = 'POST'
      form.action = checkout.actionUrl
      Object.entries(checkout.fields).forEach(([name, value]) => {
        const input = document.createElement('input')
        input.type = 'hidden'
        input.name = name
        input.value = String(value)
        form.append(input)
      })
      document.body.append(form)
      closeCart()
      form.submit()
      recoverOrder = false
    } catch (error) {
      if (orderId && recoverOrder) {
        const { error: cancelError } = await supabase.rpc('cancel_order', { p_order_id: orderId })
        if (!cancelError) {
          await cart.restore(savedItems)
          try {
            sessionStorage.removeItem(CHECKOUT_ITEMS_KEY)
          } catch {
            setCheckoutStatus('The pending order was cancelled, but your browser could not clear the saved checkout data.')
          }
        }
        if (cancelError) {
          setCheckoutStatus(`${error instanceof Error ? error.message : 'Checkout failed.'} The pending order could not be cancelled: ${cancelError.message}`)
        } else {
          setCheckoutStatus(error instanceof Error ? error.message : 'Checkout failed. Please try again.')
        }
      } else {
        setCheckoutStatus(error instanceof Error ? error.message : 'Checkout failed. Please try again.')
      }
      setCheckoutBusy(false)
    }
  }

  return (
    <Drawer open={cart.isOpen} title={`YOUR BAG (${cart.count})`} onClose={closeCart} size="large">
      {cart.items.length > 0 && (
        <div className={`cart-shipping-bar${qualifiesFreeShipping ? ' is-unlocked' : ''}`} role="status" aria-live="polite">
          <span>
            {qualifiesFreeShipping
              ? 'FREE SHIPPING UNLOCKED ✓'
              : `ADD ${rupees(remainingForFreeShipping)} MORE FOR FREE SHIPPING`}
          </span>
          <div className="cart-shipping-track" aria-hidden="true">
            <div className="cart-shipping-fill" style={{ width: `${shippingProgress}%` }} />
          </div>
        </div>
      )}

      <div className="cart-items">
        {cart.items.length === 0 ? (
          <div className="cart-empty-state">
            <p className="cart-empty">Your bag is empty.</p>
            <p className="small-note">Explore our latest heavyweight oversized graphic tees.</p>
            <a className="outline" href={ROUTES.collection} onClick={closeCart}>
              SHOP ESSENTIALS
            </a>
            {catalog.products.length > 0 && (
              <div className="cart-empty-picks">
                <span className="eyebrow">POPULAR DROPS</span>
                <div className="cart-empty-grid">
                  {catalog.products.slice(0, 3).map((product) => (
                    <button
                      key={product.slug}
                      type="button"
                      className="cart-pick"
                      onClick={() => {
                        closeCart()
                        modal.open(product.slug)
                      }}
                    >
                      {product.photos[0] && <img src={product.photos[0].src} alt={product.cardAlt} />}
                      <span>{product.name}</span>
                      <b>{rupees(product.price)}</b>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          cart.items.map((item) => {
            const product = productOf(item.product)
            const photo = product?.photos[0]?.src
            const maxQty = cart.maxQtyFor(item.product, item.size)
            const atMax = item.qty >= maxQty
            return (
              <div className="cart-line" key={item.name}>
                <a
                  href={product ? productHref(product.slug) : ROUTES.collection}
                  aria-label={`View ${item.product}`}
                  onClick={(e) => {
                    if (!product) return
                    e.preventDefault()
                    closeCart()
                    modal.open(product.slug)
                  }}
                >
                  {photo ? <img className="cart-line-photo" src={photo} alt={item.product} /> : <span className="cart-line-photo" />}
                </a>
                <div className="cart-line-info">
                  <a
                    className="cart-line-name"
                    href={product ? productHref(product.slug) : ROUTES.collection}
                    onClick={(e) => {
                      if (!product) return
                      e.preventDefault()
                      closeCart()
                      modal.open(product.slug)
                    }}
                  >
                    <b>{item.product}</b>
                  </a>
                  <span className="cart-line-price">{rupees(item.price)} each</span>
                  <div className="cart-line-controls">
                    <label className="cart-size">
                      <span>SIZE</span>
                      <select
                        value={item.size}
                        aria-label={`Size for ${item.product}`}
                        onChange={(e) => {
                          const res = cart.changeSize(item.name, e.target.value as Size)
                          if (!res.ok) {
                            toast.show(`Size ${e.target.value} is currently out of stock.`, { tone: 'error' })
                          } else if (res.reason) {
                            toast.show(`Quantity adjusted to ${res.maxQty} based on availability.`, { tone: 'info' })
                          }
                        }}
                      >
                        {SIZES.map((size) => {
                          const available =
                            size === item.size || !inventory.ready || inventory.quantity(item.product, size) > 0
                          return (
                            <option key={size} value={size} disabled={!available}>
                              {available ? size : `${size} — sold out`}
                            </option>
                          )
                        })}
                      </select>
                    </label>
                    <div className="cart-qty">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.product} size ${item.size}`}
                        onClick={() => cart.decrement(item.name)}
                      >
                        −
                      </button>
                      <span aria-label={`Quantity for ${item.product}`}>{item.qty}</span>
                      <button
                        type="button"
                        disabled={atMax}
                        aria-label={`Increase quantity for ${item.product} size ${item.size}`}
                        onClick={() => {
                          const res = cart.increment(item.name)
                          if (!res.ok) {
                            toast.show(
                              res.reason === 'stock'
                                ? `Only ${res.maxQty} available in size ${item.size}.`
                                : `Maximum ${res.maxQty} per size.`,
                              { tone: 'info' },
                            )
                          }
                        }}
                      >
                        +
                      </button>
                    </div>
                    {product && (
                      <button
                        type="button"
                        className="cart-remove"
                        onClick={() => saveForLater(item)}
                      >
                        SAVE FOR LATER
                      </button>
                    )}
                    <button
                      type="button"
                      className="cart-remove"
                      aria-label={`Remove ${item.product} size ${item.size} from bag`}
                      onClick={() => cart.remove(item.name)}
                    >
                      REMOVE
                    </button>
                  </div>
                  {atMax && maxQty > 0 && (
                    <span className="cart-limit-note">
                      Max available qty ({maxQty}) in bag
                    </span>
                  )}
                </div>
                <b className="cart-line-total">{rupees(item.qty * item.price)}</b>
              </div>
            )
          })
        )}
      </div>

      <div className="cart-foot">
        {cart.items.length > 0 && (
          <div className="cart-totals">
            <div className="cart-total-row">
              <span>SUBTOTAL</span>
              <span>{rupees(cart.subtotal)}</span>
            </div>
            <div className="cart-total-row">
              <span>SHIPPING</span>
              <span>{estimatedShipping === 0 ? 'FREE' : rupees(estimatedShipping)}</span>
            </div>
            <div className="drawer-total">
              <span>EST. TOTAL</span>
              <strong>{rupees(estimatedTotal)}</strong>
            </div>
          </div>
        )}

        {showCheckout ? (
          <form className="cart-checkout" onSubmit={startCheckout}>
            {account.userId ? (
              account.addresses.length ? (
                <label className="cart-checkout-address">
                  <span>DELIVER TO</span>
                  <select value={selectedAddressId} onChange={(event) => setAddressId(event.target.value)} required>
                    {account.addresses.map((address) => (
                      <option key={address.id} value={address.id}>
                        {address.name} — {address.line1}, {address.city} ({address.pincode}){address.is_default ? ' · Default' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="small-note">
                  Add a saved address before checkout.{' '}
                  <a href={ROUTES.addresses} onClick={closeCart}>
                    ADD ADDRESS
                  </a>
                </p>
              )
            ) : (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  closeCart()
                  onOpenProfile()
                }}
              >
                SIGN IN TO CHECKOUT
              </button>
            )}
            <p className="small-note">Pay securely via UPI, Cards, or Netbanking on PayU.</p>
            {checkoutStatus && (
              <p className="small-note cart-checkout-status" role="alert">
                {checkoutStatus}
              </p>
            )}
            <div className="cart-checkout-actions">
              <button type="button" className="outline" onClick={() => setCheckoutOpen(false)} disabled={checkoutBusy}>
                BACK TO BAG
              </button>
              {account.userId && account.addresses.length > 0 && (
                <button className="outline cart-primary-cta" type="submit" disabled={checkoutBusy || !cart.items.length}>
                  {checkoutBusy ? 'CONNECTING TO PAYU…' : `PAY ${rupees(estimatedTotal)} →`}
                </button>
              )}
            </div>
          </form>
        ) : (
          <>
            {cart.items.length > 0 && (
              <>
                <p className="small-note">Taxes included where applicable · Secure PayU checkout.</p>
                <button className="outline cart-checkout-button cart-primary-cta" type="button" onClick={() => setCheckoutOpen(true)}>
                  PROCEED TO CHECKOUT →
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Drawer>
  )
}

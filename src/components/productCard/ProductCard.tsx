import type { MouseEvent } from 'react'
import { SIZES } from '../../constants/site'
import { useCart } from '../../context/cart/useCart'
import { useCatalog } from '../../context/catalog/useCatalog'
import { useInventory } from '../../context/inventory/useInventory'
import { useQuickAdd } from '../../context/quickAdd/useQuickAdd'
import { useToast } from '../../context/toast/useToast'
import { useWishlist } from '../../context/wishlist/useWishlist'
import { productHref } from '../../data/products'
import type { Product, Size } from '../../types'
import { rupees } from '../../utils/format'
import { isNewProduct } from '../../utils/search'
import { HeartIcon } from '../common/Icons'
import './ProductCard.css'

interface ProductCardProps {
  product: Product
  /** Opens the product (popup). Without it the card links to the product page. */
  onOpen?: (slug: string) => void
  /** false for the duplicate copies in a looping rail. */
  focusable?: boolean
}

/** Product tile with hover image swap, wishlist toggle, stock badges, and quick-size bar. */
export function ProductCard({ product, onOpen, focusable = true }: ProductCardProps) {
  const quickAdd = useQuickAdd()
  const cart = useCart()
  const catalog = useCatalog()
  const inventory = useInventory()
  const wishlist = useWishlist()
  const toast = useToast()

  const href = productHref(product.slug)
  const tabIndex = focusable ? undefined : -1
  const primaryPhoto = product.photos[0]
  const hoverPhoto = product.photos[1]
  const saved = wishlist.isSaved(product.slug)

  const totalStock = inventory.ready
    ? SIZES.reduce((sum, s) => sum + inventory.quantity(product.name, s), 0)
    : null
  const isSoldOut = totalStock === 0
  const isLowStock = totalStock !== null && totalStock > 0 && totalStock <= 5
  const isNew = isNewProduct(product, catalog.products)

  const open = (e: MouseEvent) => {
    if (!onOpen) return
    e.preventDefault()
    onOpen(product.slug)
  }

  const quickAddSize = (e: MouseEvent, size: Size) => {
    e.preventDefault()
    e.stopPropagation()
    const result = cart.add(product.name, size, product.price)
    if (!result.ok) {
      toast.show(
        result.reason === 'stock'
          ? `Size ${size} is out of stock or at max available quantity.`
          : `You already have the maximum quantity for size ${size}.`,
        { tone: 'error' },
      )
      return
    }
    toast.show(`Added ${product.name} (${size}) to bag`, {
      tone: 'success',
      action: { label: 'VIEW BAG', onClick: cart.open },
    })
  }

  return (
    <article className={`product product-card${isSoldOut ? ' is-sold-out' : ''}`}>
      <div className="product-media-wrap">
        <a
          className="product-open-link"
          href={href}
          aria-label={`View ${product.name}`}
          draggable={false}
          tabIndex={tabIndex}
          onClick={open}
        >
          {primaryPhoto ? (
            <>
              <img
                className="product-photo is-primary"
                src={primaryPhoto.src}
                alt={product.cardAlt}
                draggable={false}
                loading="lazy"
                decoding="async"
                fetchPriority="low"
              />
              {hoverPhoto && (
                <img
                  className="product-photo is-secondary"
                  src={hoverPhoto.src}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />
              )}
            </>
          ) : (
            <span className="product-photo product-photo-placeholder" aria-hidden="true">
              DUSKEO
            </span>
          )}
        </a>

        <div className="product-badges" aria-hidden="true">
          {isSoldOut ? (
            <span className="product-badge is-soldout">SOLD OUT</span>
          ) : (
            <>
              {isNew && <span className="product-badge">NEW</span>}
              {isLowStock && <span className="product-badge is-low">LOW STOCK</span>}
            </>
          )}
        </div>

        <button
          type="button"
          className={`product-wish${saved ? ' is-saved' : ''}`}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={saved}
          tabIndex={tabIndex}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            wishlist.toggle(product.slug, product.name)
          }}
        >
          <HeartIcon filled={saved} />
        </button>

        {!isSoldOut && (
          <div className="product-quick-sizes" aria-label={`Quick add ${product.name}`}>
            {SIZES.map((size) => {
              const available = !inventory.ready || inventory.quantity(product.name, size) > 0
              return (
                <button
                  key={size}
                  type="button"
                  disabled={!available}
                  tabIndex={tabIndex}
                  aria-label={`Add ${product.name} size ${size} to bag`}
                  onClick={(e) => quickAddSize(e, size)}
                >
                  {size}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <span className="product-theme-tag">{product.theme.toUpperCase()}</span>
      <a className="product-name product-open-name" href={href} draggable={false} tabIndex={tabIndex} onClick={open}>
        {product.name}
      </a>
      <div className="price">{rupees(product.price)}</div>
      <button type="button" className="add" tabIndex={tabIndex} onClick={() => quickAdd.open(product)}>
        {isSoldOut ? 'NOTIFY ME' : 'ADD TO BAG +'}
      </button>
    </article>
  )
}

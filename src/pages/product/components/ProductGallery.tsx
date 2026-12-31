import { useEffect, useState } from 'react'
import type { Product } from '../../../types'

export function ProductGallery({ product }: { product: Product }) {
  const [active, setActive] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const photos = product.photos
  const safeIndex = active < photos.length ? active : 0
  const main = photos[safeIndex]

  useEffect(() => {
    if (!zoomed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false)
      else if (e.key === 'ArrowRight' && photos.length > 1) setActive((i) => (i + 1) % photos.length)
      else if (e.key === 'ArrowLeft' && photos.length > 1) setActive((i) => (i - 1 + photos.length) % photos.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoomed, photos.length])

  if (!main) {
    return (
      <section className="product-detail-gallery" aria-label={`${product.name} photos`}>
        <div className="product-detail-main-photo product-photo-placeholder">DUSKEO</div>
      </section>
    )
  }

  return (
    <section className="product-detail-gallery" aria-label={`${product.name} photos`}>
      <button
        type="button"
        className="product-detail-main-btn"
        aria-label={`Zoom ${product.name} ${main.label.toLowerCase()}`}
        onClick={() => setZoomed(true)}
      >
        <img
          className="product-detail-main-photo"
          src={main.src}
          alt={`${product.name} ${main.label.toLowerCase()}`}
        />
        <span className="product-zoom-hint" aria-hidden="true">TAP TO ZOOM</span>
      </button>

      {photos.length > 1 && (
        <div className="product-detail-thumbs">
          {photos.map((photo, i) => (
            <button
              key={`${i}-${photo.src}`}
              type="button"
              className={`product-detail-thumb${i === safeIndex ? ' is-active' : ''}`}
              aria-label={photo.label}
              aria-pressed={i === safeIndex}
              onClick={() => setActive(i)}
            >
              <img src={photo.src} alt={photo.alt} />
            </button>
          ))}
        </div>
      )}

      {zoomed && (
        <div
          className="product-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} enlarged photo`}
          onClick={(e) => e.target === e.currentTarget && setZoomed(false)}
        >
          <button
            type="button"
            className="product-lightbox-close"
            aria-label="Close zoom"
            onClick={() => setZoomed(false)}
          >
            ×
          </button>
          {photos.length > 1 && (
            <button
              type="button"
              className="product-lightbox-nav is-prev"
              aria-label="Previous photo"
              onClick={() => setActive((i) => (i - 1 + photos.length) % photos.length)}
            >
              ‹
            </button>
          )}
          <img src={main.src} alt={`${product.name} ${main.label.toLowerCase()}`} />
          {photos.length > 1 && (
            <button
              type="button"
              className="product-lightbox-nav is-next"
              aria-label="Next photo"
              onClick={() => setActive((i) => (i + 1) % photos.length)}
            >
              ›
            </button>
          )}
        </div>
      )}
    </section>
  )
}

import { ProductCard } from '../../../components/productCard/ProductCard'
import { useCatalog } from '../../../context/catalog/useCatalog'
import { useProductModal } from '../../../context/productModal/useProductModal'
import { useRecentlyViewed } from '../../../hooks/useRecentlyViewed'
import './RecentlyViewed.css'

export function RecentlyViewed({ excludeSlug }: { excludeSlug?: string }) {
  const { slugs } = useRecentlyViewed(excludeSlug)
  const catalog = useCatalog()
  const modal = useProductModal()

  const products = slugs
    .map((slug) => catalog.findProduct(slug))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4)

  if (!products.length) return null

  return (
    <section className="recently-viewed" aria-labelledby="recently-viewed-title">
      <div className="recently-viewed-head">
        <span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span>
        <h2 id="recently-viewed-title">RECENTLY VIEWED</h2>
      </div>
      <div className="recently-viewed-grid">
        {products.map((product) => (
          <ProductCard key={product.slug} product={product} onOpen={modal.open} />
        ))}
      </div>
    </section>
  )
}

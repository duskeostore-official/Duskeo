import { SIZES } from '../constants/site'
import { PRODUCTS } from '../data/products'
import { NEW_WINDOW_DAYS, PRICE_RANGES } from '../data/searchConfig'
import type { Product, SearchFilters, Size, SortKey } from '../types'

export interface ScoredProduct {
  product: Product
  score: number
}

const SYNONYMS: Record<string, string[]> = {
  tee: ['tee', 'tshirt', 't-shirt', 'shirt'],
  tees: ['tee', 'tshirt', 't-shirt', 'shirt'],
  tshirt: ['tee', 'tshirt', 't-shirt', 'shirt'],
  tshirts: ['tee', 'tshirt', 't-shirt', 'shirt'],
  't-shirt': ['tee', 'tshirt', 't-shirt', 'shirt'],
  't-shirts': ['tee', 'tshirt', 't-shirt', 'shirt'],
  oversize: ['oversized', 'oversize', 'baggy'],
  oversized: ['oversized', 'oversize', 'baggy'],
  baggy: ['oversized', 'baggy'],
  blk: ['black'],
  black: ['black'],
  ronin: ['ronin', 'samurai'],
  japanese: ['japanese', 'samurai', 'anime'],
}

const tokenize = (text: string) => {
  const normalized = text
    .toLowerCase()
    .replace(/\bt[\s-]?shirts?\b/g, 'tshirt')
  return normalized.split(/[^a-z0-9₹-]+/).filter(Boolean)
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function fieldScore(text: string, variant: string, baseWeight: number): number {
  if (!text.includes(variant)) return 0
  const boundary = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(variant)}(?:$|[^a-z0-9])`)
  if (boundary.test(text)) return baseWeight * 2
  return baseWeight
}

/**
 * Text search with synonym expansion ("tee" ↔ "t-shirt") and word-boundary weighting.
 * Matches in the name count most, then theme, then the rest of the copy.
 */
export function searchProducts(products: Product[], query: string): ScoredProduct[] {
  const terms = tokenize(query)
  if (!terms.length) return products.map((product) => ({ product, score: 0 }))

  return products
    .map((product) => {
      const name = product.name.toLowerCase().replace(/\bt[\s-]?shirts?\b/g, 'tshirt')
      const theme = product.theme.toLowerCase()
      const rest = [product.kicker, product.description, ...product.specs.map((s) => s.value)]
        .join(' ')
        .toLowerCase()
        .replace(/\bt[\s-]?shirts?\b/g, 'tshirt')

      let score = 0
      for (const term of terms) {
        const variants = SYNONYMS[term] ?? [term]
        let best = 0
        for (const variant of variants) {
          const s = fieldScore(name, variant, 3) + fieldScore(theme, variant, 2) + fieldScore(rest, variant, 1)
          if (s > best) best = s
        }
        if (!best) return null
        score += best
      }
      return { product, score }
    })
    .filter((r): r is ScoredProduct => r !== null)
}

type QuantityFn = (product: string, size: Size) => number

export function applyFilters(results: ScoredProduct[], filters: SearchFilters, quantity: QuantityFn) {
  const ranges = PRICE_RANGES.filter((r) => filters.prices.includes(r.id))
  return results.filter(({ product: p }) => {
    if (filters.themes.length && !filters.themes.includes(p.theme)) return false
    if (ranges.length && !ranges.some((r) => r.test(p.price))) return false
    if (filters.sizes.length && !filters.sizes.some((s) => quantity(p.name, s) > 0)) return false
    if (filters.inStockOnly && !SIZES.some((s) => quantity(p.name, s) > 0)) return false
    return true
  })
}

export function sortResults(results: ScoredProduct[], sort: SortKey): Product[] {
  const indexed = results.map((r, i) => ({ ...r, i }))
  const by: Record<SortKey, (a: (typeof indexed)[number], b: (typeof indexed)[number]) => number> = {
    relevance: (a, b) => b.score - a.score || a.i - b.i,
    newest: (a, b) => b.product.launchedAt.localeCompare(a.product.launchedAt) || a.i - b.i,
    'price-asc': (a, b) => a.product.price - b.product.price || a.i - b.i,
    'price-desc': (a, b) => b.product.price - a.product.price || a.i - b.i,
    name: (a, b) => a.product.name.localeCompare(b.product.name),
  }
  return indexed.sort(by[sort]).map((r) => r.product)
}

const DAY_MS = 86_400_000
const fallbackNewest = Math.max(
  0,
  ...PRODUCTS.map((p) => Date.parse(p.launchedAt)).filter((t) => Number.isFinite(t)),
)

/** True for products from the latest drop window (NEW badge). */
export const isNewProduct = (p: Product, catalog?: Product[]) => {
  const launched = Date.parse(p.launchedAt)
  if (!Number.isFinite(launched)) return false
  const newest = catalog?.length
    ? Math.max(0, ...catalog.map((item) => Date.parse(item.launchedAt)).filter((t) => Number.isFinite(t)))
    : Math.max(fallbackNewest, launched)
  const diff = newest - launched
  return diff >= 0 && diff <= NEW_WINDOW_DAYS * DAY_MS
}

export const activeFilterCount = (f: SearchFilters) =>
  f.themes.length + f.prices.length + f.sizes.length + (f.inStockOnly ? 1 : 0)

/** Adds the value if missing, removes it if present. */
export const toggleIn = <T>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

/** Seeded shuffle — stable for one page load, different on the next. */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items]
  let s = seed || 1
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

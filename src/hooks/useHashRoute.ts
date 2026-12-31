import { useCallback, useEffect, useMemo, useState } from 'react'
import { ROUTES } from '../constants/routes'
import { findProduct } from '../data/products'
import { isStoreCollectionSlug } from '../data/campaignCollections'
import { POLICIES } from '../data/policies'
import type { Product, Route, SearchMode } from '../types'

const currentHash = () => window.location.hash

/** Maps a location hash to the view it should show (same rules as the original site). */
export function parseRoute(hash: string, products: Product[] = []): Route {
  const lower = hash.toLowerCase()
  if (lower === ROUTES.women) return { view: 'women' }
  if (lower === ROUTES.ourStory) return { view: 'story' }
  if (lower === ROUTES.faq) return { view: 'faq' }
  if (lower === ROUTES.customDesign) return { view: 'customDesign' }
  if (lower === ROUTES.orders) return { view: 'orders' }
  if (lower === ROUTES.addresses) return { view: 'addresses' }
  if (lower.startsWith(ROUTES.collectionPrefix)) {
    const slug = lower.slice(ROUTES.collectionPrefix.length)
    if (isStoreCollectionSlug(slug)) return { view: 'collection', slug }
  }
  if (lower.startsWith(ROUTES.orderPrefix)) {
    const rawId = hash.slice(ROUTES.orderPrefix.length).split('?')[0]
    const orderId = Number(rawId)
    if (Number.isInteger(orderId) && orderId > 0) return { view: 'order', orderId }
  }
  if (lower.startsWith('#checkout-result-')) {
    const [orderPart, query = ''] = hash.slice('#checkout-result-'.length).split('?')
    const orderId = Number(orderPart)
    const state = new URLSearchParams(query).get('state')
    if (
      Number.isInteger(orderId) &&
      orderId > 0 &&
      (state === 'success' || state === 'failed' || state === 'pending' || state === 'refunded')
    ) {
      return { view: 'checkoutResult', orderId, state }
    }
  }
  for (const mode of ['search', 'explore'] as const) {
    const base = ROUTES[mode]
    if (lower === base || lower.startsWith(base + '?')) {
      const params = new URLSearchParams(hash.slice(base.length + 1))
      return { view: 'search', query: params.get('q') ?? '', mode }
    }
  }
  if (lower.startsWith('#product-')) {
    const rawSlug = hash.slice('#product-'.length).split('?')[0]
    const normalized = rawSlug.toLowerCase()
    const match = products.length
      ? products.find((product) => product.slug === rawSlug || product.slug.toLowerCase() === normalized)
      : findProduct(rawSlug) ?? findProduct(normalized)
    if (match) return { view: 'product', slug: match.slug }
  }
  if (lower.startsWith('#campaign-')) {
    return { view: 'campaign', slug: lower.slice('#campaign-'.length).split('?')[0] }
  }
  if (lower.startsWith(ROUTES.policyPrefix)) {
    const id = lower.slice(1)
    return { view: 'policy', policyId: POLICIES.some((p) => p.id === id) ? id : POLICIES[0].id }
  }
  const anchor = hash.slice(1)
  const isPlain = !anchor || [ROUTES.home, ROUTES.top, ROUTES.admin].includes(lower as never)
  return { view: 'home', anchor: isPlain ? undefined : anchor }
}

/** Hash for the search page (plain or explore mode), optionally with a query. */
export const searchHref = (query = '', mode: SearchMode = 'search') =>
  query.trim() ? `${ROUTES[mode]}?${new URLSearchParams({ q: query.trim() })}` : ROUTES[mode]

export function useHashRoute(products: Product[] = []) {
  const [hash, setHash] = useState(currentHash)

  useEffect(() => {
    const sync = () => setHash(currentHash())
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  /** Go to a hash route (adds a history entry). */
  const navigate = useCallback((href: string) => {
    if (window.location.hash === href) return
    window.location.hash = href
  }, [])

  /** Drop the hash without a new history entry (used when closing admin). */
  const clearHash = useCallback(() => {
    history.replaceState(history.state, '', window.location.pathname + window.location.search)
    setHash('')
  }, [])

  const route = useMemo(() => parseRoute(hash, products), [hash, products])

  return { hash, route, navigate, clearHash }
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MAX_BAG_QTY, SIZES } from '../../constants/site'
import { STORAGE_KEYS } from '../../constants/storage'
import { supabase } from '../../lib/supabase'
import type { CartItem, Size } from '../../types'
import { readJson, writeJson } from '../../utils/storage'
import { useInventory } from '../inventory/useInventory'
import { useToast } from '../toast/useToast'
import { CartContext, type CartActionResult } from './cartContext'

const lineName = (product: string, size: string) => `${product} — ${size}`
const validSize = (value: unknown): value is Size =>
  typeof value === 'string' && (SIZES as readonly string[]).includes(value)

function sanitizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Map<string, CartItem>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Partial<CartItem>
    if (typeof item.product !== 'string' || !item.product.trim()) continue
    if (!validSize(item.size)) continue
    const price = Number(item.price)
    const qty = Math.floor(Number(item.qty))
    if (!Number.isFinite(price) || price < 0) continue
    if (!Number.isFinite(qty) || qty <= 0) continue
    const name = lineName(item.product, item.size)
    const existing = seen.get(name)
    seen.set(name, {
      name,
      product: item.product,
      size: item.size,
      price,
      qty: Math.min(MAX_BAG_QTY, (existing?.qty ?? 0) + qty),
    })
  }
  return Array.from(seen.values())
}

interface CartRow {
  variant_id: number
  quantity: number
  product_variants: { sizes: { label: string } | null; products: { title: string; price_paise: number } | null } | null
}

/**
 * Signed in: the bag is saved in cart_items, so it comes back after signing out and in again.
 * Guest: the bag is kept in this browser and merged into the saved bag at sign-in (only cleared
 * once all merge writes succeed).
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const inventory = useInventory()
  const toast = useToast()
  const [items, setItems] = useState<CartItem[]>(() =>
    sanitizeCartItems(readJson<unknown>(STORAGE_KEYS.guestBag, [])),
  )
  const [isOpen, setIsOpen] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const itemsRef = useRef(items)
  const userRef = useRef<string | null>(null)
  const syncSeqRef = useRef(0)
  const variantIds = useRef(new Map<string, number>())

  const commit = useCallback((next: CartItem[]) => {
    itemsRef.current = next
    setItems(next)
    if (!userRef.current) writeJson(STORAGE_KEYS.guestBag, next)
  }, [])

  const maxQtyFor = useCallback(
    (product: string, size: Size) => {
      if (!inventory.ready) return MAX_BAG_QTY
      const avail = inventory.quantity(product, size)
      return Math.max(0, Math.min(MAX_BAG_QTY, avail))
    },
    [inventory],
  )

  const variantId = useCallback(async (product: string, size: string) => {
    const name = lineName(product, size)
    const cached = variantIds.current.get(name)
    if (cached) return cached
    const { data, error } = await supabase
      .from('product_variants')
      .select('id, products!inner(title), sizes!inner(label)')
      .eq('products.title', product)
      .eq('sizes.label', size)
      .limit(1)
      .maybeSingle()
    if (error || !data) return null
    variantIds.current.set(name, data.id)
    return data.id
  }, [])

  /** Mirrors one line into cart_items; quantity 0 deletes it. Returns false on DB error. */
  const save = useCallback(
    async (product: string, size: string, qty: number, user = userRef.current): Promise<boolean> => {
      if (!user) return true
      const id = await variantId(product, size)
      if (!id) return false
      if (qty > 0) {
        const { error } = await supabase.from('cart_items').upsert({ user_id: user, variant_id: id, quantity: qty })
        return !error
      }
      const { error } = await supabase.from('cart_items').delete().eq('user_id', user).eq('variant_id', id)
      return !error
    },
    [variantId],
  )

  const loadSaved = useCallback(
    async (user: string, seq: number): Promise<boolean> => {
      const { data, error } = await supabase
        .from('cart_items')
        .select('variant_id, quantity, product_variants(sizes(label), products(title, price_paise))')
        .eq('user_id', user)
        .order('added_at')
      if (error || !data || userRef.current !== user || seq !== syncSeqRef.current) return false
      const next = (data as unknown as CartRow[]).flatMap((row) => {
        const product = row.product_variants?.products
        const size = row.product_variants?.sizes?.label
        if (!product || !size || !validSize(size)) return []
        const name = lineName(product.title, size)
        variantIds.current.set(name, row.variant_id)
        return [{ name, product: product.title, size, price: product.price_paise / 100, qty: Math.min(MAX_BAG_QTY, Math.max(1, row.quantity)) }]
      })
      commit(next)
      return true
    },
    [commit],
  )

  // Cross-tab sync for guest bag.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (userRef.current || e.key !== STORAGE_KEYS.guestBag) return
      try {
        const next = e.newValue ? sanitizeCartItems(JSON.parse(e.newValue)) : []
        itemsRef.current = next
        setItems(next)
      } catch {
        // ignore malformed external writes
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const previous = userRef.current
    userRef.current = userId
    const seq = ++syncSeqRef.current

    if (!userId) {
      if (previous) commit([])
      return
    }

    // Prevent User A's items from ever leaking into User B during a direct account switch.
    const guestItems = previous ? [] : itemsRef.current.map((item) => ({ ...item }))
    if (previous && previous !== userId) {
      commit([])
    }

    void (async () => {
      if (guestItems.length) {
        const loaded = await loadSaved(userId, seq)
        if (!loaded || seq !== syncSeqRef.current) return
        let allSaved = true
        for (const item of guestItems) {
          if (seq !== syncSeqRef.current) return
          const saved = itemsRef.current.find((i) => i.name === item.name)?.qty ?? 0
          const ok = await save(item.product, item.size, Math.min(MAX_BAG_QTY, saved + item.qty), userId)
          if (!ok) allSaved = false
        }
        // Only clear guest bag once every item merged safely.
        if (allSaved && seq === syncSeqRef.current) {
          writeJson(STORAGE_KEYS.guestBag, [])
        } else if (!allSaved && seq === syncSeqRef.current) {
          toast.show('Some items from your guest bag could not sync. Please review your bag.', { tone: 'error' })
        }
      }
      if (seq === syncSeqRef.current) {
        await loadSaved(userId, seq)
      }
    })()
  }, [commit, loadSaved, save, toast, userId])

  const setQty = useCallback(
    (product: string, size: Size, price: number, qty: number): CartActionResult => {
      const name = lineName(product, size)
      const cap = qty > 0 ? maxQtyFor(product, size) : MAX_BAG_QTY
      const requested = Math.max(0, qty)

      if (requested > 0 && cap <= 0) {
        return { ok: false, reason: 'stock', maxQty: 0 }
      }

      const quantity = Math.min(cap, requested)
      const current = itemsRef.current
      const prev = current.map((i) => ({ ...i }))
      const next =
        quantity === 0
          ? current.filter((i) => i.name !== name)
          : current.some((i) => i.name === name)
            ? current.map((i) => (i.name === name ? { ...i, qty: quantity } : i))
            : [...current, { name, product, size, price, qty: quantity }]

      commit(next)
      syncSeqRef.current += 1
      if (userRef.current) {
        void save(product, size, quantity).then((ok) => {
          if (!ok) {
            commit(prev)
            toast.show('Could not update your bag. Please try again.', { tone: 'error' })
          }
        })
      }

      if (requested > cap) {
        return {
          ok: true,
          reason: cap < MAX_BAG_QTY ? 'stock' : 'limit',
          maxQty: cap,
        }
      }
      return { ok: true }
    },
    [commit, maxQtyFor, save, toast],
  )

  const line = useCallback((name: string) => itemsRef.current.find((i) => i.name === name), [])

  const canAdd = useCallback(
    (product: string, size: Size) => (line(lineName(product, size))?.qty ?? 0) < maxQtyFor(product, size),
    [line, maxQtyFor],
  )

  const add = useCallback(
    (product: string, size: Size, price: number, qty = 1): CartActionResult => {
      const currentQty = line(lineName(product, size))?.qty ?? 0
      const cap = maxQtyFor(product, size)
      if (cap <= 0) return { ok: false, reason: 'stock', maxQty: 0 }
      if (currentQty >= cap) {
        return { ok: false, reason: cap < MAX_BAG_QTY ? 'stock' : 'limit', maxQty: cap }
      }
      return setQty(product, size, price, currentQty + Math.max(1, Math.floor(qty)))
    },
    [line, maxQtyFor, setQty],
  )

  const increment = useCallback(
    (name: string): CartActionResult => {
      const item = line(name)
      if (!item) return { ok: false, reason: 'missing' }
      const cap = maxQtyFor(item.product, item.size)
      if (item.qty >= cap) {
        return { ok: false, reason: cap < MAX_BAG_QTY ? 'stock' : 'limit', maxQty: cap }
      }
      return setQty(item.product, item.size, item.price, item.qty + 1)
    },
    [line, maxQtyFor, setQty],
  )

  const decrement = useCallback(
    (name: string) => {
      const item = line(name)
      if (item) setQty(item.product, item.size, item.price, item.qty - 1)
    },
    [line, setQty],
  )

  /** Switches a line to another size; merges into that size's line if already in the bag. */
  const changeSize = useCallback(
    (name: string, size: Size): CartActionResult => {
      const item = line(name)
      if (!item || item.size === size) return { ok: true }
      const cap = maxQtyFor(item.product, size)
      if (cap <= 0) return { ok: false, reason: 'stock', maxQty: 0 }

      const targetName = lineName(item.product, size)
      const target = line(targetName)
      const requested = (target?.qty ?? 0) + item.qty
      const qty = Math.min(cap, requested)
      const prev = itemsRef.current.map((i) => ({ ...i }))
      const next = itemsRef.current.flatMap((i) => {
        if (i.name === name) return target ? [] : [{ ...i, name: targetName, size, qty }]
        return i.name === targetName ? [{ ...i, qty }] : [i]
      })

      commit(next)
      syncSeqRef.current += 1
      if (userRef.current) {
        void (async () => {
          const deleted = await save(item.product, item.size, 0)
          const saved = deleted ? await save(item.product, size, qty) : false
          if (!deleted || !saved) {
            commit(prev)
            toast.show('Could not switch size. Please try again.', { tone: 'error' })
          }
        })()
      }

      if (requested > cap) {
        return {
          ok: true,
          reason: cap < MAX_BAG_QTY ? 'stock' : 'limit',
          maxQty: cap,
        }
      }
      return { ok: true }
    },
    [commit, line, maxQtyFor, save, toast],
  )

  const remove = useCallback(
    (name: string) => {
      const item = line(name)
      if (item) setQty(item.product, item.size, item.price, 0)
    },
    [line, setQty],
  )

  const removeProduct = useCallback(
    (product: string) => {
      const toRemove = itemsRef.current.filter((item) => item.product === product)
      if (!toRemove.length) return
      const next = itemsRef.current.filter((item) => item.product !== product)
      commit(next)
      syncSeqRef.current += 1
      if (userRef.current) {
        void Promise.all(toRemove.map((item) => save(item.product, item.size, 0)))
      }
    },
    [commit, save],
  )

  const restore = useCallback(
    async (nextItems: CartItem[]) => {
      const cleanNext = sanitizeCartItems(nextItems)
      const previousItems = itemsRef.current
      const currentUser = userRef.current
      syncSeqRef.current += 1
      commit(cleanNext)
      if (!currentUser) return

      await Promise.all(previousItems.map((item) => save(item.product, item.size, 0, currentUser)))
      await Promise.all(cleanNext.map((item) => save(item.product, item.size, item.qty, currentUser)))
    },
    [commit, save],
  )

  const openCart = useCallback(() => setIsOpen(true), [])
  const closeCart = useCallback(() => setIsOpen(false), [])

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      subtotal: items.reduce((s, i) => s + i.qty * i.price, 0),
      isOpen,
      open: openCart,
      close: closeCart,
      canAdd,
      maxQtyFor,
      add,
      increment,
      decrement,
      changeSize,
      remove,
      removeProduct,
      restore,
    }),
    [items, isOpen, openCart, closeCart, canAdd, maxQtyFor, add, increment, decrement, changeSize, remove, removeProduct, restore],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

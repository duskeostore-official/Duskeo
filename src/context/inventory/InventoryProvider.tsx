import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import type { Size, Stock } from '../../types'
import { sanitizeStock, zeroStock } from '../../utils/inventory'
import { useCatalog } from '../catalog/useCatalog'
import { InventoryContext } from './inventoryContext'

export function InventoryProvider({ children }: { children: ReactNode }) {
  const catalog = useCatalog()
  const productNames = useMemo(() => catalog.products.map((product) => product.name), [catalog.products])
  const [stock, setStock] = useState<Stock>(() => zeroStock(productNames))
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqSeq = useRef(0)
  const debounceTimer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    const seq = ++reqSeq.current
    const { data, error: fetchError } = await supabase.rpc('get_stock_levels')
    if (seq !== reqSeq.current) return
    if (fetchError || !data) {
      setError(fetchError?.message ?? 'Could not load stock availability.')
      setLoading(false)
      return
    }
    const raw: Partial<Stock> = {}
    ;(data as { product_title: string; size_label: string; quantity: number }[]).forEach((row) => {
      raw[row.product_title] ??= {} as Record<Size, number>
      raw[row.product_title][row.size_label as Size] = Number(row.quantity) || 0
    })
    setStock(sanitizeStock(raw, productNames))
    setError(null)
    setReady(true)
    setLoading(false)
  }, [productNames])

  const scheduleLoad = useCallback(() => {
    window.clearTimeout(debounceTimer.current)
    debounceTimer.current = window.setTimeout(() => void load(), 250)
  }, [load])

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0)
    const channel = supabase
      .channel('catalog-inventory')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, scheduleLoad)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, scheduleLoad)
      .subscribe()
    return () => {
      window.clearTimeout(initialLoad)
      window.clearTimeout(debounceTimer.current)
      void supabase.removeChannel(channel)
    }
  }, [load, scheduleLoad])

  const quantity = useCallback((product: string, size: Size) => stock[product]?.[size] ?? 0, [stock])

  const replace = useCallback(async (next: Stock) => {
    const slugs = new Map(catalog.products.map((product) => [product.name, product.slug]))
    const rows = Object.entries(next).flatMap(([name, quantities]) =>
      slugs.has(name)
        ? Object.entries(quantities).map(([size, quantity]) => ({
            slug: slugs.get(name),
            size,
            on_hand: Math.max(0, Math.floor(Number(quantity) || 0)),
          }))
        : [],
    )
    const { error: updateError } = await supabase.rpc('admin_set_stock', { p_rows: rows })
    if (updateError) return { ok: false, error: updateError.message }
    await load()
    return { ok: true }
  }, [catalog.products, load])

  const reset = useCallback(async () => replace(zeroStock(productNames)), [productNames, replace])

  const value = useMemo(
    () => ({ stock, ready, loading, error, retry: () => void load(), quantity, replace, reset }),
    [stock, ready, loading, error, load, quantity, replace, reset],
  )

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>
}

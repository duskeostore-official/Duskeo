import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { QuickAddSheet } from '../../components/quickAdd/QuickAddSheet'
import type { Product } from '../../types'
import { QuickAddContext } from './quickAddContext'

/** One shared size picker for every product card. */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null)
  const [open, setOpen] = useState(false)
  const raf1 = useRef<number | null>(null)
  const raf2 = useRef<number | null>(null)

  const cancelFrames = useCallback(() => {
    if (raf1.current !== null) cancelAnimationFrame(raf1.current)
    if (raf2.current !== null) cancelAnimationFrame(raf2.current)
    raf1.current = null
    raf2.current = null
  }, [])

  const show = useCallback((next: Product) => {
    cancelFrames()
    setProduct(next)
    setOpen(false)
    raf1.current = window.requestAnimationFrame(() => {
      raf2.current = window.requestAnimationFrame(() => {
        setOpen(true)
        raf1.current = null
        raf2.current = null
      })
    })
  }, [cancelFrames])

  const close = useCallback(() => {
    cancelFrames()
    setOpen(false)
  }, [cancelFrames])

  useEffect(() => cancelFrames, [cancelFrames])

  const value = useMemo(() => ({ open: show }), [show])

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      {product && <QuickAddSheet key={product.slug} product={product} open={open} onClose={close} />}
    </QuickAddContext.Provider>
  )
}

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MODAL_CLOSE_MS } from '../../constants/site'
import { recordRecentlyViewed } from '../../hooks/useRecentlyViewed'
import type { Product } from '../../types'
import { useCatalog } from '../catalog/useCatalog'
import { ProductModalContext, type ModalTransition } from './productModalContext'

const DEPTH_KEY = 'duskeoModalDepth'

const depthOf = (state: unknown) => {
  if (!state || typeof state !== 'object') return 0
  const val = (state as Record<string, unknown>)[DEPTH_KEY]
  return typeof val === 'number' && Number.isFinite(val) ? val : 0
}

const mergeHistoryState = (depth: number) => ({
  ...(history.state && typeof history.state === 'object' ? history.state : {}),
  [DEPTH_KEY]: depth,
})

/**
 * Product popup stack, kept in sync with browser history without wiping existing state keys.
 */
export function ProductModalProvider({ children }: { children: ReactNode }) {
  const catalog = useCatalog()
  const [stack, setStack] = useState<string[]>([])
  const [transition, setTransition] = useState<ModalTransition>('open')
  const [closing, setClosing] = useState(false)
  const stackRef = useRef<string[]>([])
  const closeTimer = useRef<number | undefined>(undefined)

  const commit = useCallback((next: string[]) => {
    stackRef.current = next
    setStack(next)
  }, [])

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const current = stackRef.current
      const depth = depthOf(e.state)
      if (!current.length || depth >= current.length) return
      if (depth === 0) {
        stackRef.current = []
        setClosing(true)
        window.clearTimeout(closeTimer.current)
        closeTimer.current = window.setTimeout(() => {
          setStack([])
          setClosing(false)
        }, MODAL_CLOSE_MS)
      } else {
        setTransition('pop')
        commit(current.slice(0, depth))
      }
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.clearTimeout(closeTimer.current)
    }
  }, [commit])

  const open = useCallback(
    (slug: string) => {
      window.clearTimeout(closeTimer.current)
      setClosing(false)
      recordRecentlyViewed(slug)
      history.pushState(mergeHistoryState(1), '')
      setTransition('open')
      commit([slug])
    },
    [commit],
  )

  const push = useCallback(
    (slug: string) => {
      recordRecentlyViewed(slug)
      const next = [...stackRef.current, slug]
      history.pushState(mergeHistoryState(next.length), '')
      setTransition('push')
      commit(next)
    },
    [commit],
  )

  const back = useCallback(() => {
    if (stackRef.current.length) history.back()
  }, [])

  const close = useCallback(() => {
    const depth = stackRef.current.length
    if (depth) history.go(-depth)
  }, [])

  const resolvedStack = useMemo(
    () => stack.map(catalog.findProduct).filter((p): p is Product => !!p),
    [stack, catalog.findProduct],
  )

  const value = useMemo(
    () => ({
      stack: resolvedStack,
      transition,
      closing,
      open,
      push,
      back,
      close,
    }),
    [resolvedStack, transition, closing, open, push, back, close],
  )

  return <ProductModalContext.Provider value={value}>{children}</ProductModalContext.Provider>
}

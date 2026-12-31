import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { STORAGE_KEYS } from '../../constants/storage'
import { readJson, writeJson } from '../../utils/storage'
import { useToast } from '../toast/useToast'
import { WishlistContext } from './wishlistContext'

const sanitizeSlugs = (raw: unknown): string[] =>
  Array.isArray(raw) ? Array.from(new Set(raw.filter((s): s is string => typeof s === 'string' && s.length > 0))) : []

export function WishlistProvider({ children }: { children: ReactNode }) {
  const toast = useToast()
  const [slugs, setSlugs] = useState<string[]>(() => sanitizeSlugs(readJson<unknown>(STORAGE_KEYS.wishlist, [])))

  const commit = useCallback((next: string[]) => {
    setSlugs(next)
    writeJson(STORAGE_KEYS.wishlist, next)
  }, [])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEYS.wishlist) return
      try {
        setSlugs(e.newValue ? sanitizeSlugs(JSON.parse(e.newValue)) : [])
      } catch {
        setSlugs([])
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const isSaved = useCallback((slug: string) => slugs.includes(slug), [slugs])

  const toggle = useCallback(
    (slug: string, name?: string) => {
      setSlugs((current) => {
        const exists = current.includes(slug)
        const next = exists ? current.filter((item) => item !== slug) : [slug, ...current]
        writeJson(STORAGE_KEYS.wishlist, next)
        toast.show(
          exists
            ? `Removed ${name ?? 'item'} from saved.`
            : `Saved ${name ?? 'item'} to your wishlist.`,
          { tone: exists ? 'info' : 'success' },
        )
        return next
      })
    },
    [toast],
  )

  const remove = useCallback(
    (slug: string) => {
      setSlugs((current) => {
        const next = current.filter((item) => item !== slug)
        writeJson(STORAGE_KEYS.wishlist, next)
        return next
      })
    },
    [],
  )

  const clear = useCallback(() => commit([]), [commit])

  const value = useMemo(
    () => ({ slugs, count: slugs.length, isSaved, toggle, remove, clear }),
    [slugs, isSaved, toggle, remove, clear],
  )

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

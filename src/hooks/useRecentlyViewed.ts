import { useCallback, useEffect, useState } from 'react'
import { STORAGE_KEYS } from '../constants/storage'
import { readJson, writeJson } from '../utils/storage'

const MAX_RECENT = 6

const sanitize = (raw: unknown): string[] =>
  Array.isArray(raw)
    ? Array.from(new Set(raw.filter((s): s is string => typeof s === 'string' && s.length > 0))).slice(0, MAX_RECENT)
    : []

export function recordRecentlyViewed(slug: string) {
  if (!slug) return
  const current = sanitize(readJson<unknown>(STORAGE_KEYS.recentlyViewed, []))
  const next = [slug, ...current.filter((item) => item !== slug)].slice(0, MAX_RECENT)
  writeJson(STORAGE_KEYS.recentlyViewed, next)
}

export function useRecentlyViewed(excludeSlug?: string) {
  const [slugs, setSlugs] = useState<string[]>(() => sanitize(readJson<unknown>(STORAGE_KEYS.recentlyViewed, [])))

  const refresh = useCallback(() => {
    setSlugs(sanitize(readJson<unknown>(STORAGE_KEYS.recentlyViewed, [])))
  }, [])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.recentlyViewed) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refresh])

  return {
    slugs: excludeSlug ? slugs.filter((s) => s !== excludeSlug) : slugs,
    record: useCallback((slug: string) => {
      recordRecentlyViewed(slug)
      refresh()
    }, [refresh]),
  }
}

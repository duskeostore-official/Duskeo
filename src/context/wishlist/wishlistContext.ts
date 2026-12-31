import { createContext } from 'react'

export interface WishlistContextValue {
  slugs: string[]
  count: number
  isSaved: (slug: string) => boolean
  toggle: (slug: string, name?: string) => void
  remove: (slug: string) => void
  clear: () => void
}

export const WishlistContext = createContext<WishlistContextValue | null>(null)

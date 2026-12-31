import { createContext } from 'react'
import type { CartItem, Size } from '../../types'

export interface CartActionResult {
  ok: boolean
  reason?: 'limit' | 'stock' | 'missing'
  maxQty?: number
}

export interface CartContextValue {
  items: CartItem[]
  count: number
  subtotal: number
  isOpen: boolean
  open: () => void
  close: () => void
  /** False once this size is at the per-line limit (10) or available stock cap. */
  canAdd: (product: string, size: Size) => boolean
  /** Maximum quantity allowed for this product & size (respecting stock when loaded). */
  maxQtyFor: (product: string, size: Size) => number
  add: (product: string, size: Size, price: number, qty?: number) => CartActionResult
  increment: (name: string) => CartActionResult
  decrement: (name: string) => void
  /** Moves a line to another size (merges if that size is already in the bag). */
  changeSize: (name: string, size: Size) => CartActionResult
  remove: (name: string) => void
  /** Removes every cart line matching a product name (used when archiving a product). */
  removeProduct: (product: string) => void
  restore: (items: CartItem[]) => Promise<void>
}

export const CartContext = createContext<CartContextValue | null>(null)

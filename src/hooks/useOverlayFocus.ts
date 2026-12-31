import { useEffect, useRef, type RefObject } from 'react'

/** Ref-counted body scroll lock so stacked overlays never leave scrolling stuck. */
let activeLocks = 0
let savedOverflow = ''

function lockScroll() {
  if (activeLocks === 0) {
    savedOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
  }
  activeLocks += 1
}

function unlockScroll() {
  activeLocks = Math.max(0, activeLocks - 1)
  if (activeLocks === 0) {
    document.documentElement.style.overflow = savedOverflow
  }
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Shared overlay accessibility behavior:
 * - Ref-counted scroll lock
 * - Moves initial focus inside the container
 * - Traps Tab / Shift+Tab inside the container
 * - Restores focus to the triggering element on close
 * - Calls onEscape when Escape is pressed
 */
export function useOverlayFocus(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onEscape?: () => void,
) {
  const onEscapeRef = useRef(onEscape)
  useEffect(() => {
    onEscapeRef.current = onEscape
  }, [onEscape])

  useEffect(() => {
    if (!open) return
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    lockScroll()

    const container = containerRef.current
    const focusTimer = window.setTimeout(() => {
      if (!container) return
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE)
      if (firstFocusable) firstFocusable.focus()
      else container.focus()
    }, 0)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscapeRef.current) {
        onEscapeRef.current()
        return
      }
      if (e.key !== 'Tab' || !container) return
      const elements = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      )
      if (!elements.length) {
        e.preventDefault()
        return
      }
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (e.shiftKey) {
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          e.preventDefault()
          last.focus()
        }
      } else if (document.activeElement === last || !container.contains(document.activeElement)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      unlockScroll()
      if (previousFocus && document.contains(previousFocus)) {
        previousFocus.focus()
      }
    }
  }, [open, containerRef])
}

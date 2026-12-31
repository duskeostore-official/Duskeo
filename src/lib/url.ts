/** Shared URL validation helpers to prevent javascript:/data: injection and oversized mailto URLs. */

export function isHttpUrl(value: string | null | undefined): boolean {
  if (!value) return false
  try {
    const parsed = new URL(value, window.location.origin)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function sanitizeHref(value: string | null | undefined, fallback = '#top'): string {
  const raw = value?.trim()
  if (!raw) return fallback
  if (raw.startsWith('#') || raw.startsWith('/')) return raw
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
  } catch {
    return fallback
  }
  return fallback
}

export function sanitizeImageUrl(value: string | null | undefined, fallback = ''): string {
  const raw = value?.trim()
  if (!raw) return fallback
  if (raw.startsWith('/') || raw.startsWith('./')) return raw
  if (raw.startsWith('data:image/')) return raw
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href
  } catch {
    return fallback
  }
  return fallback
}

export function isValidHttpsUrl(value: string | null | undefined): boolean {
  if (!value) return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

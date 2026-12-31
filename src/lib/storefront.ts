import { supabase } from './supabase'
import { sanitizeHref, sanitizeImageUrl } from './url'

export interface StorefrontContent {
  key: string
  title: string
  eyebrow: string
  body: string
  image_url: string
  link_url: string
  active: boolean
  sort_order: number
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export async function loadStorefrontContent() {
  const { data, error } = await supabase
    .from('storefront_content')
    .select('key, title, eyebrow, body, image_url, link_url, active, sort_order')
    .order('sort_order')
  return { data: (data ?? []) as StorefrontContent[], error }
}

export async function saveStorefrontContent(content: StorefrontContent) {
  const safeLink = content.link_url.trim() ? sanitizeHref(content.link_url, '') : ''
  if (content.link_url.trim() && !safeLink) {
    return { ok: false, error: 'Use a relative link (#/...) or a valid https:// URL.' }
  }
  const safeImage = content.image_url.trim() ? sanitizeImageUrl(content.image_url, '') : ''
  if (content.image_url.trim() && !safeImage) {
    return { ok: false, error: 'Use a valid https:// image URL.' }
  }
  const { error } = await supabase.from('storefront_content').upsert({
    ...content,
    link_url: safeLink,
    image_url: safeImage,
    updated_at: new Date().toISOString(),
  })
  return { ok: !error, error: error?.message }
}

export async function uploadStorefrontImage(key: string, file: File) {
  const extension = MIME_EXTENSIONS[file.type]
  if (!extension) {
    return { ok: false as const, error: 'Use a JPG, PNG, or WebP image.' }
  }
  if (file.size === 0 || file.size > 5_000_000) {
    return { ok: false as const, error: 'Image must be between 1 byte and 5 MB.' }
  }
  const safeKey = key.replace(/[^a-z0-9-_]/gi, '-').toLowerCase() || 'asset'
  const path = `storefront/${safeKey}-${Date.now()}.${extension}`
  const { error } = await supabase.storage.from('product-images').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  })
  if (error) return { ok: false as const, error: error.message }
  const { data } = supabase.storage.from('product-images').getPublicUrl(path)
  return { ok: true as const, url: data.publicUrl }
}

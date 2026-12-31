import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SIZES } from '../../constants/site'
import { PRODUCTS } from '../../data/products'
import { supabase } from '../../lib/supabase'
import type { Product, ProductPhoto, ProductSpec, ProductTheme } from '../../types'
import { CatalogContext } from './catalogContext'

const DEFAULT_CATEGORY_SLUG = 'oversized-tshirts'
const DEFAULT_KICKER = 'DUSKEO / GRAPHIC COLLECTION'
const VALID_THEMES: ReadonlySet<string> = new Set(['Anime', 'Samurai', 'Mythic'])

interface ProductRow {
  slug: string
  title: string
  description: string | null
  price_paise: number
  attributes: Record<string, string> | null
  images: string[] | null
  tags: string[] | null
  status: 'draft' | 'active' | 'archived'
  published_at: string | null
  colors: { name: string } | null
}

const PRODUCT_COLUMNS = 'slug, title, description, price_paise, attributes, images, tags, status, published_at, colors(name)'

const specLabel = (key: string) => key.replace(/_/g, ' ').toUpperCase()
const attributeKey = (label: string) => label.trim().toLowerCase().replace(/[^a-z]+/g, '_')

const rowToProduct = (row: ProductRow): Product => {
  const fallback = PRODUCTS.find((item) => item.slug === row.slug)
  const { theme, ...specAttributes } = row.attributes ?? {}
  const specs: ProductSpec[] = [
    ...(row.colors ? [{ label: 'COLOR', value: row.colors.name.toUpperCase() }] : []),
    ...Object.entries(specAttributes).map(([key, value]) => ({ label: specLabel(key), value: String(value) })),
  ]
  const resolvedTheme: ProductTheme =
    theme && VALID_THEMES.has(theme) ? (theme as ProductTheme) : fallback?.theme ?? 'Anime'
  const photos: ProductPhoto[] = (row.images ?? []).map((src, index) => ({
    src,
    label: index === 0 ? 'Front view' : `View ${index + 1}`,
    alt: `${row.title}${index === 0 ? ' front view' : ` view ${index + 1}`}`,
  }))
  return {
    slug: row.slug,
    name: row.title,
    price: row.price_paise / 100,
    theme: resolvedTheme,
    launchedAt: row.published_at?.slice(0, 10) ?? fallback?.launchedAt ?? new Date().toISOString().slice(0, 10),
    cardAlt: fallback?.cardAlt ?? `${row.title} front view`,
    description: row.description ?? '',
    kicker: fallback?.kicker ?? DEFAULT_KICKER,
    photos: photos.length ? photos : fallback?.photos ?? [],
    specs: specs.length ? specs : fallback?.specs ?? [],
    isDummy: row.tags?.includes('dummy') ?? false,
  }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [rows, setRows] = useState<ProductRow[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const reqSeq = useRef(0)
  const debounceTimer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    const seq = ++reqSeq.current
    const { data, error: fetchError } = await supabase
      .from('products')
      .select(PRODUCT_COLUMNS)
      .order('published_at', { ascending: false })
    if (seq !== reqSeq.current) return
    if (fetchError) {
      setError(fetchError.message)
      setLoading(false)
      return
    }
    setError(null)
    setRows((data ?? []) as unknown as ProductRow[])
    setLoading(false)
  }, [])

  const scheduleLoad = useCallback(() => {
    window.clearTimeout(debounceTimer.current)
    debounceTimer.current = window.setTimeout(() => void load(), 250)
  }, [load])

  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0)
    const channel = supabase
      .channel('catalog-products')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, scheduleLoad)
      .subscribe()
    return () => {
      window.clearTimeout(initialLoad)
      window.clearTimeout(debounceTimer.current)
      void supabase.removeChannel(channel)
    }
  }, [load, scheduleLoad])

  const liveProducts = useMemo(
    () => (rows ?? []).filter((row) => row.status === 'active').map(rowToProduct),
    [rows],
  )

  const customProducts = useMemo(
    () => liveProducts.filter((product) => !PRODUCTS.some((item) => item.slug === product.slug)),
    [liveProducts],
  )

  const deletedSlugs = useMemo(
    () => (rows ?? []).filter((row) => row.status === 'archived').map((row) => row.slug),
    [rows],
  )

  const products = useMemo(() => {
    if (!rows) return PRODUCTS
    const databaseSlugs = new Set(rows.map((row) => row.slug))
    const bundled = PRODUCTS.flatMap((product) => {
      const live = liveProducts.find((item) => item.slug === product.slug)
      if (live) return [live]
      return product.isDummy && !databaseSlugs.has(product.slug) ? [product] : []
    })
    return [...bundled, ...customProducts]
  }, [customProducts, liveProducts, rows])

  const findProduct = useCallback(
    (slug: string) => products.find((product) => product.slug === slug),
    [products],
  )

  const addProduct = useCallback(async (product: Product) => {
    if (!product.slug || !product.name || !product.description || !product.photos.length) {
      return { ok: false, error: 'Invalid product data.' }
    }
    if (products.some((item) => item.slug === product.slug)) {
      return { ok: false, error: 'A product with this URL name already exists.' }
    }
    if (products.some((item) => item.name.trim().toLowerCase() === product.name.trim().toLowerCase())) {
      return { ok: false, error: 'A product with this name already exists.' }
    }

    const colorName = product.specs.find((spec) => spec.label === 'COLOR')?.value ?? 'Black'
    const [{ data: category }, { data: color }, { data: sizes }] = await Promise.all([
      supabase.from('categories').select('id').eq('slug', DEFAULT_CATEGORY_SLUG).maybeSingle(),
      supabase.from('colors').select('id, name').ilike('name', colorName).maybeSingle(),
      supabase.from('sizes').select('id, label').eq('system', 'alpha').in('label', [...SIZES]),
    ])
    if (!category || !color || !sizes?.length) {
      return { ok: false, error: `Missing catalog setup in Supabase (category, color "${colorName}" or sizes).` }
    }

    const uploadedPaths: string[] = []
    const uploadedPhotos: ProductPhoto[] = []
    const cleanupUploads = async () => {
      if (uploadedPaths.length) {
        await supabase.storage.from('product-images').remove(uploadedPaths)
      }
    }

    for (const [index, photo] of product.photos.entries()) {
      let file: Blob
      try {
        const response = await fetch(photo.src)
        if (!response.ok) throw new Error('Bad image response')
        file = await response.blob()
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Unsupported image type')
        }
      } catch {
        await cleanupUploads()
        return { ok: false, error: 'Could not prepare one of the product photos.' }
      }
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const path = `${product.slug}/${Date.now()}-${index}.${extension}`
      const { error: uploadError } = await supabase.storage.from('product-images').upload(path, file, {
        contentType: file.type,
        upsert: false,
      })
      if (uploadError) {
        await cleanupUploads()
        return { ok: false, error: uploadError.message }
      }
      uploadedPaths.push(path)
      const { data } = supabase.storage.from('product-images').getPublicUrl(path)
      uploadedPhotos.push({ ...photo, src: data.publicUrl })
    }

    const styleCode = `DSK-${product.slug.toUpperCase()}`
    const pricePaise = Math.round(product.price * 100)
    const { data: inserted, error: insertError } = await supabase
      .from('products')
      .insert({
        style_code: styleCode,
        category_id: category.id,
        color_id: color.id,
        gender: 'unisex',
        title: product.name,
        slug: product.slug,
        description: product.description,
        attributes: {
          theme: product.theme,
          ...Object.fromEntries(
            product.specs.filter((spec) => spec.label !== 'COLOR').map((spec) => [attributeKey(spec.label), spec.value]),
          ),
        },
        images: uploadedPhotos.map((photo) => photo.src),
        mrp_paise: pricePaise,
        price_paise: pricePaise,
        status: 'active',
        published_at: product.launchedAt,
      })
      .select('id')
      .single()
    if (insertError || !inserted) {
      await cleanupUploads()
      return { ok: false, error: insertError?.message ?? 'Could not save the product.' }
    }

    const colorCode = color.name.replace(/\s+/g, '').slice(0, 3).toUpperCase()
    const { error: variantError } = await supabase.from('product_variants').insert(
      sizes.map((size) => ({ product_id: inserted.id, size_id: size.id, sku: `${styleCode}-${colorCode}-${size.label}` })),
    )
    if (variantError) {
      await supabase.from('products').delete().eq('id', inserted.id)
      await cleanupUploads()
      return { ok: false, error: variantError.message }
    }
    await load()
    return { ok: true }
  }, [load, products])

  const deleteProduct = useCallback(async (slug: string) => {
    const product = products.find((item) => item.slug === slug)
    if (!product) return { ok: false, error: 'Product not found.' }
    const { data, error: archiveError } = await supabase
      .from('products')
      .update({ status: 'archived' })
      .eq('slug', slug)
      .select('slug')
    if (archiveError) return { ok: false, error: archiveError.message }
    if (!data?.length) return { ok: false, error: 'Product could not be archived. Check permissions.' }
    await load()
    return { ok: true }
  }, [load, products])

  const value = useMemo(
    () => ({ products, customProducts, deletedSlugs, loading, error, retry: () => void load(), addProduct, deleteProduct, findProduct }),
    [products, customProducts, deletedSlugs, loading, error, load, addProduct, deleteProduct, findProduct],
  )

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

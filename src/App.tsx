import { lazy, Suspense, useEffect, useState } from 'react'
import { AdminGate } from './components/admin/AdminGate'
import { CartDrawer } from './components/cart/CartDrawer'
import { Footer } from './components/layout/Footer'
import { Header } from './components/layout/Header'
import { ProductModal } from './components/productModal/ProductModal'
import { ProfileDrawer } from './components/profile/ProfileDrawer'
import { LogoFilters } from './components/theme/LogoFilters'
import { ROUTES } from './constants/routes'
import { DEFAULT_TITLE, titleFor } from './constants/site'
import { useCart } from './context/cart/useCart'
import { useCatalog } from './context/catalog/useCatalog'
import { STORE_COLLECTIONS } from './data/campaignCollections'
import { POLICIES } from './data/policies'
import { useHashRoute } from './hooks/useHashRoute'
import { recordRecentlyViewed } from './hooks/useRecentlyViewed'
import { isSupabaseConfigured } from './lib/supabase'
import { HomePage } from './pages/home/HomePage'
import './pages/home/WomenComingSoon.css'
import type { Product, Route } from './types'

const AddressesPage = lazy(() => import('./pages/account/AddressesPage').then((module) => ({ default: module.AddressesPage })))
const CampaignPage = lazy(() => import('./pages/campaign/CampaignPage').then((module) => ({ default: module.CampaignPage })))
const CampaignCollectionPage = lazy(() => import('./pages/campaign/CampaignCollectionPage').then((module) => ({ default: module.CampaignCollectionPage })))
const OrderDetailPage = lazy(() => import('./pages/account/OrderDetailPage').then((module) => ({ default: module.OrderDetailPage })))
const CheckoutResultPage = lazy(() => import('./pages/checkout/CheckoutResultPage').then((module) => ({ default: module.CheckoutResultPage })))
const CustomDesignPage = lazy(() => import('./pages/customDesign/CustomDesignPage').then((module) => ({ default: module.CustomDesignPage })))
const OrdersPage = lazy(() => import('./pages/account/OrdersPage').then((module) => ({ default: module.OrdersPage })))
const FaqPage = lazy(() => import('./pages/faq/FaqPage').then((module) => ({ default: module.FaqPage })))
const PoliciesPage = lazy(() => import('./pages/policies/PoliciesPage').then((module) => ({ default: module.PoliciesPage })))
const ProductPage = lazy(() => import('./pages/product/ProductPage').then((module) => ({ default: module.ProductPage })))
const SearchPage = lazy(() => import('./pages/search/SearchPage').then((module) => ({ default: module.SearchPage })))
const StoryPage = lazy(() => import('./pages/story/StoryPage').then((module) => ({ default: module.StoryPage })))

function pageTitle(route: Route, findProduct: (slug: string) => { name: string } | undefined) {
  switch (route.view) {
    case 'story':
      return titleFor('Our Story')
    case 'women':
      return titleFor("Women's Collection — Coming Soon")
    case 'faq':
      return titleFor('FAQ')
    case 'customDesign':
      return titleFor('Custom Design Request')
    case 'orders':
      return titleFor('My Orders')
    case 'order':
      return titleFor('Order Details')
    case 'checkoutResult':
      return titleFor(route.state === 'success' ? 'Thank You for Your Order' : 'Order Update')
    case 'addresses':
      return titleFor('Saved Addresses')
    case 'collection':
      return titleFor(STORE_COLLECTIONS.find((collection) => collection.slug === route.slug)?.subtitle ?? 'Collection')
    case 'search':
      if (route.mode === 'explore') return titleFor('Explore the Collection')
      return titleFor(route.query ? `Search: ${route.query}` : 'Search')
    case 'product': {
      const product = findProduct(route.slug)
      return titleFor(product?.name ?? 'Product')
    }
    case 'policy':
      return titleFor(POLICIES.find((p) => p.id === route.policyId)?.navLabel ?? 'Policies')
    case 'campaign':
      return titleFor('Campaign')
    default:
      return DEFAULT_TITLE
  }
}

function CurrentPage({
  route,
  findProduct,
  onOpenProfile,
}: {
  route: Route
  findProduct: (slug: string) => Product | undefined
  onOpenProfile: () => void
}) {
  switch (route.view) {
    case 'story':
      return <StoryPage />
    case 'women':
      return (
        <main className="women-coming-soon">
          <div>
            <span className="page-kicker">DUSKEO WOMEN</span>
            <h1>THE WOMEN’S COLLECTION</h1>
            <p>Something new is on its way.</p>
            <span className="women-coming-soon-label">COMING SOON</span>
            <a className="outline" href={ROUTES.top}>BACK TO MEN’S COLLECTION</a>
          </div>
        </main>
      )
    case 'faq':
      return <FaqPage />
    case 'customDesign':
      return <CustomDesignPage />
    case 'orders':
      return <OrdersPage onOpenProfile={onOpenProfile} />
    case 'order':
      return <OrderDetailPage key={route.orderId} orderId={route.orderId} onOpenProfile={onOpenProfile} />
    case 'checkoutResult':
      return <CheckoutResultPage key={`${route.orderId}-${route.state}`} orderId={route.orderId} state={route.state} onOpenProfile={onOpenProfile} />
    case 'addresses':
      return <AddressesPage onOpenProfile={onOpenProfile} />
    case 'search':
      return <SearchPage key={`${route.mode}-${route.query}`} initialQuery={route.query} mode={route.mode} />
    case 'product': {
      const product = findProduct(route.slug)
      if (!product) return <HomePage />
      return <ProductPage key={route.slug} product={product} />
    }
    case 'policy':
      return <PoliciesPage policyId={route.policyId} />
    case 'campaign':
      return <CampaignPage slug={route.slug} />
    case 'collection':
      return <CampaignCollectionPage key={route.slug} slug={route.slug} />
    default:
      return <HomePage />
  }
}

export default function App() {
  const catalog = useCatalog()
  const cart = useCart()
  const { hash, route } = useHashRoute(catalog.products)
  const [profileOpen, setProfileOpen] = useState(false)
  const closeCart = cart.close
  const anchor = route.view === 'home' ? route.anchor : undefined
  const womenActive = route.view === 'women'
  const isAdminPath =
    window.location.pathname === '/admin' ||
    window.location.pathname === '/admin/' ||
    hash.toLowerCase() === ROUTES.admin

  useEffect(() => {
    const onNavigate = () => {
      closeCart()
      setProfileOpen(false)
    }
    window.addEventListener('hashchange', onNavigate)
    return () => window.removeEventListener('hashchange', onNavigate)
  }, [closeCart])

  useEffect(() => {
    if (isAdminPath) {
      document.title = titleFor('Admin')
      return
    }
    document.title = pageTitle(route, catalog.findProduct)
    if (route.view === 'product') {
      recordRecentlyViewed(route.slug)
    }
    if (anchor) {
      requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }))
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [route, anchor, catalog.findProduct, isAdminPath])

  const closeAdmin = () => {
    window.location.assign('/')
  }

  if (isAdminPath) {
    return (
      <>
        <LogoFilters />
        <AdminGate onClose={closeAdmin} />
      </>
    )
  }

  return (
    <>
      <LogoFilters />
      {!isSupabaseConfigured && (
        <div className="env-warning-banner" role="alert">
          Store backend is not configured. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to enable live stock, accounts, and checkout.
        </div>
      )}
      <Header womenActive={womenActive} onOpenProfile={() => setProfileOpen(true)} />
      <Suspense fallback={<main className="page-loading" aria-label="Loading page"><span className="loading-spinner" aria-hidden="true" /></main>}>
        <CurrentPage route={route} findProduct={catalog.findProduct} onOpenProfile={() => setProfileOpen(true)} />
      </Suspense>
      <Footer />
      <ProductModal />
      <CartDrawer onOpenProfile={() => setProfileOpen(true)} />
      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  )
}

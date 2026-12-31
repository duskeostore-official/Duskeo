import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { AccountProvider } from './context/account/AccountProvider'
import { CartProvider } from './context/cart/CartProvider'
import { CatalogProvider } from './context/catalog/CatalogProvider'
import { InventoryProvider } from './context/inventory/InventoryProvider'
import { ProductModalProvider } from './context/productModal/ProductModalProvider'
import { QuickAddProvider } from './context/quickAdd/QuickAddProvider'
import { ToastProvider } from './context/toast/ToastProvider'
import { WishlistProvider } from './context/wishlist/WishlistProvider'
import { ThemeProvider } from './theme/ThemeProvider'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <ToastProvider>
          <WishlistProvider>
            <CatalogProvider>
              <InventoryProvider>
                <CartProvider>
                  <AccountProvider>
                    <ProductModalProvider>
                      <QuickAddProvider>
                        <App />
                      </QuickAddProvider>
                    </ProductModalProvider>
                  </AccountProvider>
                </CartProvider>
              </InventoryProvider>
            </CatalogProvider>
          </WishlistProvider>
        </ToastProvider>
      </ErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)

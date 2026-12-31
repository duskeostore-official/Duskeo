# DUSKEO — Beyond Ordinary

> **Wear Progress. Repeat.**  
> Official storefront and admin platform for **DUSKEO**, a heavyweight oversized graphic tee brand built with React 19, TypeScript, Vite, and Supabase — featuring PayU Hosted Checkout and NimbusPost fulfillment.

![React](https://img.shields.io/badge/React-19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres_%2B_Edge_Functions-3ecf8e?logo=supabase&logoColor=white)

---

## Features

### Storefront
- **Editorial dark & light themes** with persistent preference, cross-tab sync, and dynamic `theme-color` meta updates.
- **Hero campaign carousel** driven by `storefront_content`, with swipe support, hover/focus pause, accessible play/pause control, and active/inactive campaign toggling.
- **Product discovery & search** with synonym expansion (`tee` ↔ `t-shirt`), word-boundary scoring, theme/price/size/in-stock filters, sorting, and live drop badges (`NEW`, `LOW STOCK`, `SOLD OUT`).
- **Interactive product cards** with desktop hover photo crossfade, quick-size hover add bar, and wishlist heart toggle.
- **Product modal & full product page** with click-to-zoom keyboard-navigable gallery lightbox, quantity stepper, inline PIN-code delivery check, share link, trust strip, sticky desktop gallery, and sticky mobile Add-to-Bag bar.
- **Recently viewed & wishlist** persisted in `localStorage` with cross-tab sync and accessible toast notifications.
- **Persistent shopping bag** with live guest-to-account merge, stock-capped quantities, size switching, save-for-later, free-shipping progress bar (`₹1,498` threshold), subtotal/shipping/total breakdown, and empty-bag recovery picks.
- **Customer accounts** with profile editing, saved address book (with PIN lookup), order history with `All` / `Active` / `Cancelled` tabs, tracking details, and order support requests.
- **Custom Design Studio** (`#custom-design`) allowing shoppers to submit custom apparel ideas with front/back image previews and uploads.

### Admin Dashboard (`/admin` or `#admin`)
- Protected by Supabase Auth + `is_admin()` RPC verification.
- **Inventory & Storefront**: Live stock grid synced with Supabase, product upload/archive with theme and collection assignment, and hero/campaign content editing.
- **Orders**: Searchable placed orders list, printable receipts, courier/AWB tracking updates, and NimbusPost serviceability rate checks & shipment booking.
- **Shipping Package Settings**: Configurable parcel presets (1 tee, 2 tees, 3+ tees) that snapshot onto placed orders.
- **Custom Design Requests**: Review customer submissions, status updates, and signed URL access to uploaded reference images.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, CSS custom properties (zero external CSS framework)
- **Backend:** Supabase (PostgreSQL, Row Level Security, Storage, Realtime, Edge Functions / Deno)
- **Payments:** PayU Hosted Checkout with SHA-512 hash + server-to-server `verify_payment` verification
- **Shipping:** NimbusPost v2 Serviceability & Shipment Booking APIs
- **Tooling:** ESLint 10, `node --test` (with `--experimental-strip-types`)

---

## Project Structure

```text
duskeo.store/
├── docs/
│   └── PAYU_CHECKOUT.md            # Detailed PayU setup & verification guide
├── public/campaigns/               # Static campaign artwork
├── src/
│   ├── assets/images/              # Brand logo & product photography
│   ├── components/
│   │   ├── account/                # Profile, AddressBook, OrderList
│   │   ├── admin/                  # Inventory, Orders, Storefront, Shipping, Custom Design
│   │   ├── cart/                   # CartDrawer with free-shipping bar & PayU checkout
│   │   ├── common/                 # Drawer, BottomSheet, Icons, ErrorBoundary, RichText
│   │   ├── layout/                 # Header (+ promo bar), MobileMenu, Footer
│   │   ├── productCard/            # ProductCard & infinite ProductRail
│   │   ├── productModal/           # Stacked browser-history product modal
│   │   ├── profile/                # Sign-in / Sign-up / Account / Saved items drawer
│   │   ├── quickAdd/               # PIN-first mobile size picker sheet
│   │   └── theme/                  # Logo SVG filters & theme toggle
│   ├── constants/                  # Routes, site defaults, storage keys, theme tokens
│   ├── context/                    # Account, Cart, Catalog, Inventory, Modal, QuickAdd, Toast, Wishlist
│   ├── data/                       # Fallback products, campaigns, policies, FAQ, size guide
│   ├── hooks/                      # Hash router, infinite rail, overlay focus trap, recently viewed
│   ├── lib/                        # Supabase client, storefront API, URL sanitization
│   ├── pages/                      # Home, Search/Explore, Product, Campaign, Account, Checkout, Story, FAQ, Policies, Custom Design
│   ├── styles/                     # Global base styles, utilities, focus & loading states
│   ├── theme/                      # ThemeProvider & context
│   ├── types/                      # Shared TypeScript interfaces
│   └── utils/                      # Formatting, search, inventory, orders, phone, recommendations
├── supabase/
│   ├── config.toml                 # Edge Function JWT verification settings
│   ├── functions/
│   │   ├── _shared/                # Shared shipping-package validation helpers
│   │   ├── payu-hosted-checkout/   # Creates signed PayU payment request
│   │   ├── payu-callback/          # Public PayU POST callback with hash + API verification
│   │   ├── payu-confirm-payment/   # Authenticated payment status reconciliation
│   │   ├── nimbuspost-serviceability/
│   │   └── nimbuspost-create-shipment/
│   └── migrations/                 # Sequential SQL migrations (001 through 015)
└── tests/
    ├── shippingPackages.test.ts    # Shipping package preset selection tests
    └── utils.test.ts               # Currency, kebab-case, and URL sanitization tests
```

---

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a local `.env` file (ignored by Git):

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-anon-key>
VITE_SUPPORT_EMAIL=duskeo@duskeo.store
```

> **Never** place service-role keys, PayU merchant salts, or NimbusPost API secrets in `VITE_*` variables or commit them to Git.

### 3. Run locally

```bash
npm run dev
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server with HMR |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint across the repository |
| `npm run test:shipping-packages` | Run shipping-package unit tests |

To run all unit tests:

```bash
node --experimental-strip-types --test tests/shippingPackages.test.ts tests/utils.test.ts
```

---

## Supabase Backend Setup

### Database Migrations

Apply migrations in order from `supabase/migrations/` (`001` → `015`):

- `001`–`004`: Core store, customer auth, hybrid e-commerce schema, and legacy cleanup
- `005`–`007`: Delivery check, address user isolation, and PIN-code location cache
- `008`–`010`: Storefront content, campaign collections, and anime collection
- `011`: PayU payment attempt uniqueness guard
- `012`–`013`: Custom design requests & front/back image uploads
- `014`: NimbusPost shipping package presets, parcel snapshots & booking reservations
- `015`: Idempotent security & integrity hardening (drops legacy `take_inventory`, locks `pincode_locations` writes to admins, guards `apply_payment_webhook` & `mark_refund` state transitions, prevents overlapping NimbusPost reservations, restricts `shipments` column updates, adds URL scheme `CHECK` constraints, triggers package assignment on order `INSERT`)

### Edge Functions & Secrets

Deploy all 5 Edge Functions from the repository root:

```bash
supabase functions deploy payu-hosted-checkout
supabase functions deploy payu-callback
supabase functions deploy payu-confirm-payment
supabase functions deploy nimbuspost-serviceability
supabase functions deploy nimbuspost-create-shipment
```

Configure these **Supabase Edge Function secrets** in your project dashboard:

**PayU** (see [docs/PAYU_CHECKOUT.md](docs/PAYU_CHECKOUT.md) for full details):
- `PAYU_ENV` — `test` or `production` (defaults to `test`)
- `PAYU_MERCHANT_KEY` / `PAYU_MERCHANT_SALT` — test credentials
- `PAYU_LIVE_MERCHANT_KEY` / `PAYU_LIVE_MERCHANT_SALT` — production credentials
- `STORE_URL` — public HTTPS URL of the storefront (no trailing path)

**NimbusPost**:
- `NIMBUSPOST_API_KEY`
- `NIMBUSPOST_API_SECRET`
- `NIMBUSPOST_PICKUP_PINCODE`

Supabase automatically supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

### NimbusPost Shipping Package Presets

When an order is placed, a database trigger snapshots the matching preset per warehouse parcel in `order_shipping_packages`:

- **1 T-shirt:** `500 g`, `30 × 25 × 5 cm`
- **2 T-shirts:** `900 g`, `32 × 28 × 7 cm`
- **3 or more T-shirts:** `1300 g`, `35 × 30 × 10 cm`

Admins can edit presets in **Shipping Package Settings** (applies to future orders) or override dimensions for an individual parcel. Booking reserves each item set before calling NimbusPost and keeps ambiguous attempts locked to prevent duplicate bookings — always verify the displayed order reference in NimbusPost before retrying an uncertain request.

---

## Pre-Launch Checklist

- [ ] Apply all Supabase migrations (`001`–`015`) and deploy all 5 Edge Functions.
- [ ] Configure PayU (`test` → verify success/failure/mismatch → `production`) and NimbusPost secrets.
- [ ] Schedule `pg_cron` jobs for `expire_unpaid_orders()`, `close_completed_orders()`, and `refresh_popularity()`.
- [ ] Replace placeholder grievance officer / registered business address details in `src/data/policies.ts`.
- [ ] Confirm final production sample notes in `src/data/sizeGuide.ts` and `src/data/faq.ts`.
- [ ] Crop dark letterbox edges on the `CRIMSON RONIN TEE` photo asset for pixel-perfect card framing.

---

## Links

- **Instagram:** [@duskeo.store](https://www.instagram.com/duskeo.store/)
- **Contact:** duskeo@duskeo.store

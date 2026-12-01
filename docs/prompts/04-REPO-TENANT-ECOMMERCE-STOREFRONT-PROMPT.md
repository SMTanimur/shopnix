# 04 — Build Prompt: Multi-Tenant Ecommerce Storefront Engine (Separate Git Repository 3)

> **Target Repository:** Independent Git Repository `tenant-ecommerce-storefront` (Git-ignored in Main SaaS Turborepo under `external-apps/tenant-ecommerce-storefront` or standalone repo).
> **Architecture Rule:** Shared multi-tenant Next.js App Router storefront serving **all** tenants dynamically from a single deployment. **Zero** tenant-specific backend logic, **zero** direct MongoDB access. Consumes **only** `/api/v1/storefront/*` APIs.

---

## 1. Dynamic Hostname Tenant Resolution & Multi-Mode Support

1. **Middleware & Server-Side Tenant Bootstrap:**
   - Reads verified `X-Forwarded-Host` (or `Host`) header on every request.
   - Calls `GET /api/v1/storefront/bootstrap` (tagged with `tenant:{hostname}:bootstrap` for Next.js ISR caching) to resolve `{ tenant_id, slug, website_type, template_renderer_key, template_version, theme, navigation, seo_defaults, canonical_origin, feature_flags }`.
   - Handles `404` (unknown/unverified domain) with a clean branded fallback page and `403` (suspended tenant) with a clean maintenance/unavailable notice.
   - If the tenant has a verified primary custom domain (`https://brand.com`) and the visitor hits `{slug}.shopnix.app`, optionally perform a 301 canonical redirect to `https://brand.com`.
2. **Supported Storefront Modes:**
   - `ecommerce_only`, `ecommerce_and_blog` (seamlessly links `/blog` to Repo 4 via Edge Path Proxy or `blog.brand.com`), and `business_with_ecommerce`.

---

## 2. Versioned Safe Template Runtime (`templates/ecommerce/*`)

```text
tenant-ecommerce-storefront/
├── src/
│   ├── app/
│   │   ├── page.tsx                       # Declarative Homepage Sections Renderer
│   │   ├── products/page.tsx              # Filterable Catalog & Search
│   │   ├── products/[slug]/page.tsx       # PDP (Gallery, Variants, Stock, JSON-LD)
│   │   ├── categories/[slug]/page.tsx     # Category Listing
│   │   ├── cart/page.tsx                  # Cart (noindex)
│   │   ├── checkout/page.tsx              # Idempotent Checkout (noindex)
│   │   ├── account/page.tsx               # Customer Order History (noindex)
│   │   ├── [page_slug]/page.tsx           # Dynamic Static/Legal Pages
│   │   ├── contact/page.tsx
│   │   ├── sitemap.ts                     # Dynamic Per-Tenant Sitemap
│   │   ├── robots.ts                      # Dynamic Per-Tenant Robots.txt
│   │   └── api/revalidate/route.ts        # HMAC-Signed On-Demand ISR Endpoint
│   ├── templates/
│   │   ├── registry.ts                    # Maps renderer_key -> Versioned React Template
│   │   ├── minimal-luxe/
│   │   ├── brikvent-commerce/
│   │   └── hybrid-brand/
│   ├── theme/                             # Safe CSS Variable Injector from Theme JSON
│   └── lib/                               # Typed storefrontClient + HMAC Verifier
```

### Strict Rendering Security
- **Zero arbitrary customer JavaScript execution** (`eval`, raw `<script>` tags from theme JSON are forbidden).
- Theme colors, fonts, spacing, and section ordering are mapped cleanly to CSS custom properties and whitelisted React section components (`hero_banner`, `featured_products`, `category_grid`, `promo_strip`, `testimonials_verified`, `newsletter_signup`, `featured_blog_posts`).

---

## 3. Commerce Flows, SEO & Performance (Lighthouse 90+ Target)
- **Idempotent Checkout:** Generates a client `Idempotency-Key` per checkout attempt and submits to `POST /api/v1/storefront/checkout`, supporting COD, local payments (bKash/SSLCommerz), and global cards with real-time stock validation & coupon application.
- **On-Demand ISR Revalidation (`POST /api/revalidate`):** Verifies `X-Shopnix-Signature` (HMAC-SHA256 using `REVALIDATION_SECRET`) and calls `revalidateTag()` / `revalidatePath()` for instant product, price, stock, and theme updates.
- **Enterprise Tenant SEO (`@shopnix/seo`):**
  - Domain-aware `<link rel="canonical">` (always uses verified custom domain when active, never exposing platform subdomains).
  - JSON-LD: `Product` (price, currency, availability, SKU, images), `BreadcrumbList`, `WebSite` + `SearchAction`.
  - Responsive `next/image` configured for AWS CloudFront, Cloudflare R2, and Cloudinary CDN domains.
  - Server Components by default; minimal client JS bundle (interactive islands only for Variant Selector, Cart Drawer, and Checkout Form).

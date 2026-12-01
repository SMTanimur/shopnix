# 05 — Build Prompt: Multi-Tenant Blog & Editorial Frontend Engine (Separate Git Repository 4)

> **Target Repository:** Independent Git Repository `tenant-blog-frontend` (Git-ignored in Main SaaS Turborepo under `external-apps/tenant-blog-frontend` or standalone repo).
> **Architecture Rule:** Shared multi-tenant Next.js App Router editorial & blog engine serving **all** blog and hybrid tenants from a single deployment. **Zero** direct MongoDB access; consumes **only** `/api/v1/storefront/*` APIs.

---

## 1. Dual-Mode Hostname & Subpath Resolution

Must seamlessly support **both** standalone blog domains and hybrid Ecommerce+Blog subpath mounting via the Edge Reverse Proxy:
1. **Standalone / Subdomain Mode:** `https://myblog.shopnix.app` or `https://blog.brand.com` or `https://publication.com` (mounted at `/`).
2. **Hybrid Subpath Mode (via Edge Proxy):** `https://brand.com/blog/*` (receives `X-Forwarded-Host: brand.com` and `X-Shopnix-Mount-Path: /blog`, automatically prefixing internal links, canonical URLs, RSS links, and sitemaps with `/blog` while sharing the root domain's SEO authority and header navigation back to `/products`!).

---

## 2. Versioned Editorial Template Runtime (`templates/blog/*`)

```text
tenant-blog-frontend/
├── src/
│   ├── app/
│   │   ├── page.tsx                       # Editorial Home (Featured Story, Latest Feed, Categories)
│   │   ├── [slug]/page.tsx                # Article Reader (Typography, TOC, Reading Progress, JSON-LD)
│   │   ├── category/[slug]/page.tsx       # Category Archive with Pagination
│   │   ├── tag/[slug]/page.tsx            # Tag Archive
│   │   ├── author/[slug]/page.tsx         # Author Bio & Articles
│   │   ├── search/page.tsx                # Full-Text Blog Search
│   │   ├── rss.xml/route.ts               # Dynamic Per-Tenant RSS 2.0 Feed
│   │   ├── sitemap.ts                     # Dynamic Per-Tenant Blog Sitemap
│   │   ├── robots.ts                      # Dynamic Robots.txt
│   │   └── api/revalidate/route.ts        # HMAC-Signed On-Demand ISR Endpoint
│   ├── templates/
│   │   ├── registry.ts                    # Maps renderer_key -> Versioned Editorial Template
│   │   ├── editorial-serif/               # Long-form publication aesthetic
│   │   ├── modern-magazine/               # Multi-column visual magazine grid
│   │   └── minimal-journal/               # Clean developer/creator newsletter style
│   ├── components/
│   │   ├── block-renderer/                # Safe declarative JSON block renderer + Embedded Product Cards
│   │   └── reading-progress/
│   └── lib/
```

---

## 3. Editorial Craft, Hybrid Commerce Integration & SEO

- **Safe Block Renderer (`block-renderer`):** Renders structured `content_blocks` (headings with auto-generated anchor TOC, callouts, syntax-highlighted code blocks, responsive CDN images, pull quotes, tables) plus **Live Embedded Product Cards** (for `ecommerce_and_blog` tenants, allowing readers to click "Shop Now" straight into Repo 3's product page).
- **Editorial SEO Excellence:**
  - `BlogPosting` / `Article` JSON-LD (`headline`, `description`, `image`, `author`, `publisher`, `datePublished`, `dateModified`, `mainEntityOfPage`).
  - `BreadcrumbList` schema, domain-aware canonical URLs, dynamic OpenGraph & Twitter cards, clean pagination metadata, and live `/rss.xml` feed.
- **Instant Publishing Freshness (`POST /api/revalidate`):** Verifies HMAC-SHA256 `X-Shopnix-Signature` from the backend's BullMQ `cache-invalidation` worker and calls `revalidateTag()` whenever an article is published, scheduled, updated, or theme settings change.
- **Performance:** Server Components by default, optimal webfont loading (`next/font`), responsive AWS CloudFront / Cloudinary / R2 images, targeting Lighthouse 90+ on mobile and desktop.

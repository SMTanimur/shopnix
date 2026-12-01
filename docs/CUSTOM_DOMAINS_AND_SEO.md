# Shopnix — 3-Tier Domain Management, Hybrid Edge Routing & SEO Specification

## 1. Three-Tier Domain Architecture

Every tenant can operate across three domain modes managed through `platform_main.tenant_domains`:

### Tier 1: Automatic Default Platform Subdomain (`platform_subdomain`)
- Automatically provisioned during Step 15 of Tenant Provisioning: `https://{tenant_slug}.shopnix.app`.
- Covered by wildcard Edge SSL (`*.shopnix.app`), instantly live in seconds with zero DNS work required from the merchant.

### Tier 2: Buy a Custom Domain Directly Inside Shopnix (`purchased_domain`)
- Powered by a provider-agnostic `DomainRegistrarAdapter` interface (supporting **Namecheap**, **Cloudflare Registrar**, **GoDaddy Reseller**, and **Sandbox**).
- Flow:
  1. Merchant searches availability & annual pricing via `GET /api/v1/merchant/domains/search?q=mybrand.com`.
  2. Merchant purchases via `POST /api/v1/merchant/domains/purchase` (creates `payments` record with `payment_type: 'domain_registration'`).
  3. BullMQ `domain-verification` worker registers the domain via the registrar API, auto-provisions DNS `A`/`CNAME` + TXT verification records, triggers Edge SSL issuance, and sets `verification_status: 'verified'` and `ssl_status: 'active'` automatically.

### Tier 3: Connect Your Own Existing Domain — BYOD (`custom_byod`)
- Requires `entitlements.custom_domain === true` and `usage.domain_count < entitlements.max_domains`.
- Anti-Hijack Verification Flow:
  1. Merchant enters `shop.mybrand.com` or `mybrand.com`.
  2. Backend checks global uniqueness in `tenant_domains` (preventing domain hijacking across tenants) and generates a cryptographic TXT record (`_shopnix-verify.mybrand.com` = `shopnix-verify=<token>`).
  3. Merchant adds the TXT + CNAME/A record at their DNS provider and clicks **Verify DNS**.
  4. BullMQ worker queries authoritative DNS (`dns.resolveTxt` / `dns.resolveCname`), transitions `verification_status: 'verified'`, triggers automated ACME / Cloudflare for SaaS SSL issuance, and writes `platform:domain:{hostname}` to Redis.
- **Security Invariant:** An unverified domain (`verification_status !== 'verified'`) is **never** resolved for public storefront or blog traffic.

---

## 2. Hybrid Edge Reverse Proxy & Path Routing (Repo 3 Ecommerce + Repo 4 Blog on One Domain)

When a tenant runs `ecommerce_and_blog` across two separate frontend repositories (`tenant-ecommerce-storefront` and `tenant-blog-frontend`), our Edge Router supports both topologies cleanly:

1. **Subpath Mode (Default — Best for Domain Authority SEO):**
   - `https://brand.com/*` → Routed to **Repo 3 (`tenant-ecommerce-storefront`)** with `X-Forwarded-Host: brand.com`.
   - `https://brand.com/blog` and `https://brand.com/blog/*` → Routed seamlessly at the Edge (Cloudflare Worker / Nginx) to **Repo 4 (`tenant-blog-frontend`)** with `X-Forwarded-Host: brand.com` and `X-Shopnix-Mount-Path: /blog`.
   - Single SSL certificate, shared root cookies, unified canonical origin (`https://brand.com`).
2. **Subdomain Mode (Optional):**
   - `https://brand.com` → Repo 3 (`tenant-ecommerce-storefront`).
   - `https://blog.brand.com` → Repo 4 (`tenant-blog-frontend`).

---

## 3. SEO Architecture (Main SaaS & Tenant Storefronts/Blogs)

### Domain-Aware Canonical URL Rule
When a tenant has a **verified primary custom domain** (`https://brand.com`), all canonical tags (`<link rel="canonical">`), OpenGraph `og:url`, sitemaps, and JSON-LD URLs MUST use `https://brand.com`—**never** leaking `{slug}.shopnix.app`. Requests hitting `{slug}.shopnix.app` optionally 301-redirect to the verified primary custom domain to eliminate duplicate-content penalties.

### Structured Data & Metadata (`packages/seo`)
- **Main SaaS Marketing Site:** `Organization`, `SoftwareApplication`, `FAQPage`, pricing metadata, dynamic `sitemap.xml`, `robots.txt`.
- **Tenant Ecommerce Storefront (Repo 3):** `Product` (price, currency, availability, SKU, images), `BreadcrumbList`, `WebSite` + `SearchAction`, per-tenant `sitemap.xml` & `robots.txt`, `noindex` on `/cart`, `/checkout`, `/account`.
- **Tenant Blog Frontend (Repo 4):** `BlogPosting` / `Article` (headline, author, datePublished, dateModified, image, publisher), `BreadcrumbList`, RSS/Atom XML feeds, pagination canonicals, custom per-article OG images.

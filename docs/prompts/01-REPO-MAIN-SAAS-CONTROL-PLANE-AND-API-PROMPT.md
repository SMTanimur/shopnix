# 01 — Build Prompt: Main SaaS Platform Control Plane, Landing Website & Central NestJS API (Main Turborepo)

> **Target Repository:** Main Git Repository (`shopnix` — Turborepo + Bun).
> **Scope:** Public SaaS Marketing Website, Template Marketplace, Self-Serve Onboarding, Main SaaS Platform Control Plane (`/admin`), Central NestJS Multi-Tenant API (`apps/api`), and Shared Core Packages (`packages/*`).
> **Strict Exclusion:** Do **NOT** place Merchant Ecommerce Admin, Merchant Blog Admin, Ecommerce Storefront, or Blog Frontend source code inside this repository. Their local checkouts live in `external-apps/*` which is git-ignored and excluded from `turbo.json`.

---

## 1. `apps/web` — Main SaaS Platform Frontend (Next.js App Router + Tailwind CSS 4 + shadcn/ui)

### A. Public SaaS Website (`(public)/*` — Server Components by default, Lighthouse 90+ SEO)
Build crisp, Anti-Slop, high-conversion pages using `@shopnix/ui`, Magic UI accents, and Motion Brew micro-interactions (respecting `prefers-reduced-motion`):
- `/` — **Landing Page:** Clear value proposition (Launch your Ecommerce Store, Editorial Blog, or Hybrid Brand in 60 seconds with 0% sales commission & dedicated database isolation), interactive Ecommerce vs. Blog vs. Hybrid mode switcher, real platform architecture highlights, instant domain search bar.
- `/features`, `/features/ecommerce`, `/features/blog` — Dedicated deep dives for Ecommerce capabilities (Brikvent-class speed, variants, atomic inventory, COD/local + global payments) and Blog/Editorial capabilities (block editor, scheduling, SEO, RSS, hybrid content commerce).
- `/templates` & `/templates/[slug]` — **Interactive Template Marketplace:** Filter by website type (`ecommerce`, `blog`, `combined`, `business`), pricing (`free`, `paid`, `subscription_exclusive`), category, live responsive preview modal, and "Use This Template" CTA.
- `/pricing` — **Dynamic Plan & Add-On Matrix:** Fetched live from `GET /api/v1/public/plans` (zero hardcoded tiers), monthly/annual toggle, modular add-on calculator (Ecommerce, Blog, Extra Storage, Domains, Team Seats).
- `/faq`, `/about`, `/contact`, `/docs`, `/privacy`, `/terms`, `sitemap.ts`, `robots.ts` — Full OpenGraph, Twitter, Canonical, and JSON-LD (`Organization`, `SoftwareApplication`, `FAQPage`).

### B. Self-Serve Onboarding & Live Provisioning (`(onboarding)/*`)
1. Account registration & email verification.
2. Select Website Type (`ecommerce_only`, `blog_only`, `ecommerce_and_blog`, `business_with_ecommerce`, `business_with_blog`).
3. Select Plan + Optional Add-Ons + Choose Default Subdomain (`{slug}.shopnix.app`) or search & purchase a custom domain.
4. Pick a Free or Paid Template.
5. Checkout via provider-agnostic Billing Adapter → Redirect to **Live 23-Step Provisioning Tracker** polling `GET /api/v1/onboarding/provisioning/:job_id` → Launch buttons into **Ecommerce Admin**, **Blog Admin**, and **Live Website**.

### C. Main SaaS Platform Control Plane (`(control-plane)/admin/*` — Platform Owner & Staff RBAC)
- **Global Workspace Switcher (Top Bar & Tenant Row Actions):**
  - Allows `platform_owner`, `platform_super_admin`, and authorized `platform_support_staff` to switch seamlessly from **Main SaaS Control Plane** into any tenant's **Ecommerce Dashboard** (`merchant-ecommerce-admin`) or **Blog Dashboard** (`merchant-blog-admin`) via `POST /api/v1/platform/tenants/:id/switch-session` (with mandatory audit logging).
- **Platform Analytics Overview (`/admin`):** Total/Active/Trial/Suspended tenants, MRR, ARR, churn, failed payments, provisioning health, website-type distribution, template adoption, and MongoDB cluster pool telemetry.
- **Tenant Management (`/admin/tenants` & `/admin/tenants/[id]`):** Search/filter, tenant profile, owner & members, dedicated DB health (`cluster_id`, `database_name`, `schema_version`, backup status), domains (subdomain / purchased / BYOD), entitlements & admin overrides, usage meters, provisioning history, suspend/reactivate/archive, GDPR export trigger, and 1-click Workspace Switcher.
- **Dynamic Plan & Add-On Builder (`/admin/plans`):** Create/edit/archive plans, set feature flags, numeric limits (`-1` unlimited), trial days, commission rates, and modular add-ons.
- **Template Marketplace Governance (`/admin/templates`):** Create/edit/publish/deprecate templates, upload preview media, manage SemVer versions and theme `config_json_schema`, set free/paid/exclusive rules.
- **Billing, Domains, Provisioning Jobs, Staff RBAC & Audit Logs (`/admin/billing`, `/admin/domains`, `/admin/jobs`, `/admin/staff`, `/admin/audit-logs`, `/admin/settings`):** Full operational governance including Media Provider config (`aws_s3`, `cloudinary`, `cloudflare_r2`) and Registrar settings.

---

## 2. `apps/api` — Central NestJS Multi-Tenant API (`/api/v1`)

Implement all modular NestJS domains with strict `snake_case` MongoDB schemas and `AsyncLocalStorage` singleton architecture:
- **Infrastructure:** `TenantContextService` (CLS), Multi-Cluster `TenantConnectionManager` (pooled `useDb` + LRU cache + regex guard), `BaseTenantRepository<T>`, `MigrationRunner`, `RedisCacheService`, BullMQ queues (`tenant-provisioning`, `domain-verification`, `cache-invalidation`, `notifications`, `usage-metering`, `tenant-export-and-cleanup`), `SsoWorkspaceSwitcherService`.
- **Platform Control Plane Modules:** `auth`, `users`, `platform-admin`, `tenants`, `tenant-registry`, `tenant-database`, `tenant-resolution`, `tenant-provisioning`, `plans`, `subscriptions`, `entitlements`, `billing`, `payments`, `templates`, `template-marketplace`, `domains` (Subdomain + Registrar Purchase + BYOD Verification), `usage`, `notifications`, `audit`, `webhooks`, `health`.
- **Tenant-Routed Domain Modules (Strict Dedicated DB Isolation):** `ecommerce`, `products`, `inventory`, `orders` (with `Idempotency-Key` & 15m stock reservation), `customers`, `blog`, `pages`, `themes`, `media` (`AwsS3MediaAdapter`, `CloudinaryMediaAdapter`, `CloudflareR2MediaAdapter` + atomic quota check), `analytics`.

---

## 3. Verification & Definition of Done
- OpenAPI spec exported to `docs/openapi/v1.json` and `@shopnix/api-client` builds cleanly.
- `bun run lint`, `bun run typecheck`, `bun test` (including the 9-Point Cross-Tenant Isolation Security Suite), and `bun run build` all exit `0`.

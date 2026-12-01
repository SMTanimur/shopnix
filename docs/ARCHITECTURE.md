# Shopnix — System Architecture Specification (5-Repository Multi-Tenant SaaS)

## 1. High-Level Topology

Shopnix separates the **Central SaaS Control Plane & Backend Engine** (this Turborepo) from the **4 Tenant-Facing Applications** (maintained in 4 separate, Git-ignored Git repositories). Every external application communicates exclusively over versioned HTTPS REST APIs (`/api/v1/*`) using strictly typed contracts generated from OpenAPI.

```mermaid
flowchart TB
    subgraph EdgeLayer["Edge Proxy & Global CDN"]
        EdgeProxy["Cloudflare Workers / Nginx Reverse Proxy\n• {slug}.shopnix.app (Default Subdomain)\n• Purchased & BYOD Custom Domains\n• Path Routing: brand.com/* -> Ecom | brand.com/blog/* -> Blog"]
        MediaCDN["Media CDN\n(AWS CloudFront / Cloudinary / Cloudflare R2)"]
    end

    subgraph ExternalRepos["4 Independent Git Repositories (Ignored in Main .gitignore & turbo.json)"]
        Repo1["Repo 1: merchant-ecommerce-admin\n(Next.js App Router)"]
        Repo2["Repo 2: merchant-blog-admin\n(Next.js App Router)"]
        Repo3["Repo 3: tenant-ecommerce-storefront\n(Next.js SSR + ISR)"]
        Repo4["Repo 4: tenant-blog-frontend\n(Next.js SSR + ISR)"]
    end

    subgraph MainRepo["Main Git Repository: shopnix (Turborepo + Bun)"]
        Web["apps/web (Next.js App Router)\n• Public Marketing, Pricing & Template Marketplace\n• Self-Serve Onboarding & Live Provisioning\n• Main SaaS Control Plane (/admin) + Workspace Switcher"]
        API["apps/api (NestJS /api/v1)\n• Platform Plane (/platform/*)\n• Merchant Plane (/merchant/ecommerce/* & /merchant/blog/*)\n• Storefront Plane (/storefront/ecommerce/* & /storefront/blog/*)\n• SSO Switcher (/auth/sso/*) & Webhooks (/webhooks/*)"]
        Pkgs["Shared Packages (packages/*)\nui | types | validators | database | auth\napi-client | logger | seo | config | shared"]
    end

    subgraph DataInfra["Isolated Data, Cache & Queue Plane"]
        Redis["Redis 7 + BullMQ\n• Provisioning Queue (23-Step Saga)\n• Domain DNS/SSL & Registrar Queue\n• ISR Cache-Invalidation Queue\n• Rate Limits, Distributed Locks & Tenant Cache"]
        PlatformDB[("MongoDB: platform_main\n(18 snake_case collections)")]
        Cluster01[("MongoDB Cluster 01\ntenant_01_acme | tenant_02_blog")]
        Cluster02[("MongoDB Cluster 02\ntenant_501_brand | ...")]
    end

    EdgeProxy --> Repo3
    EdgeProxy --> Repo4
    Web --> API
    Repo1 --> API
    Repo2 --> API
    Repo3 --> API
    Repo4 --> API
    API --> Redis
    API --> PlatformDB
    API --> Cluster01
    API --> Cluster02
    API -->|"Pre-Signed URLs / Upload Signatures"| MediaCDN
    API -->|"Signed HMAC POST /api/revalidate"| Repo3
    API -->|"Signed HMAC POST /api/revalidate"| Repo4
```

---

## 2. Main Turborepo Structure & Strict Boundaries

```text
shopnix/
├── apps/
│   ├── web/                          # Public SaaS Website + Main SaaS Control Plane (/admin)
│   └── api/                          # Central NestJS Multi-Tenant API & Background Workers
├── packages/
│   ├── ui/                           # Anti-slop Radix/shadcn + Tailwind CSS 4 primitives
│   ├── types/                        # Pure TypeScript domain & API contracts (zero runtime deps)
│   ├── validators/                   # Strict snake_case Zod schemas (shared by Web & API)
│   ├── database/                     # Mongoose snake_case plugin, Multi-Cluster TenantConnectionManager, Migrator
│   ├── auth/                         # JWT/Session verifier, Platform & Tenant RBAC, SSO Switcher tokens
│   ├── api-client/                   # Versioned typed HTTP SDKs for all 5 applications
│   ├── logger/                       # Structured Pino logger with tenant_id, request_id & PII redaction
│   ├── seo/                          # Domain-aware Canonical URLs, JSON-LD, OpenGraph, Sitemap helpers
│   ├── config/                       # Shared environment validation & constants
│   └── shared/                       # Pure utilities (money, dates, slugs, error envelopes)
├── tooling/
│   ├── eslint/                       # Strict workspace boundary & anti-slop ESLint rules
│   └── typescript/                   # Strict tsconfig presets (noImplicitAny, exactOptionalPropertyTypes)
├── external-apps/                    # GIT-IGNORED & EXCLUDED FROM TURBO (Local checkout for Repos 1–4)
├── docs/                             # Complete SaaS Architecture Bible & Master Prompt Suite
├── .agent/                           # AI Coding Rules (Anti-Slop, snake_case, Tenant Isolation)
├── .github/workflows/                # CI/CD: Lint, Typecheck, Unit, Integration, Cross-Tenant Security
├── TODO.md                           # Live 15-Phase Progress Tracker
├── turbo.json                        # Scoped strictly to apps/* and packages/*
└── package.json
```

### Boundary Enforcement Rules
1. `apps/web` **never** imports from `apps/api`. All communication uses `@shopnix/api-client`.
2. `packages/*` **never** imports from `apps/*`.
3. `external-apps/*` is ignored in `.gitignore` and excluded in `turbo.json` inputs so the 4 standalone repositories never pollute the Main SaaS Git history or Turborepo cache.
4. **Zero Merchant/Storefront Source Code** lives inside `apps/web`. `apps/web` contains strictly the Public SaaS Marketing Website, Onboarding, and the **Main SaaS Platform Control Plane**.

---

## 3. Platform Owner, Staff & Merchant Workspace Switcher Architecture

Shopnix provides a unified **Cross-App SSO Workspace Switcher** so authorized users move seamlessly across the Control Plane, Ecommerce Admin, and Blog Admin without re-entering credentials:

1. **Platform Owner / Platform Staff (`platform_admins`):**
   - Roles: `platform_owner`, `platform_super_admin`, `platform_support_staff`, `platform_finance_staff`, `platform_template_curator`.
   - From `/admin` in `apps/web`, Platform Owners and authorized Staff select any tenant and click **Switch to Ecommerce Dashboard** or **Switch to Blog Dashboard**.
   - `POST /api/v1/platform/tenants/:tenant_id/switch-session` validates RBAC, writes an immutable `audit_logs` record (`action: 'workspace_impersonation_started'`), generates a **single-use, 60-second TTL cryptographic `sso_exchange_code`** stored in Redis (`platform:sso:{code}`), and redirects to `https://ecom-admin.shopnix.app/sso/callback?code=...` or `https://blog-admin.shopnix.app/sso/callback?code=...`.
   - The target admin exchanges the code via `POST /api/v1/auth/sso/exchange` for a scoped HttpOnly session bannered with *"Viewing as Platform Staff — Return to Control Plane"*.
2. **Hybrid Merchants (`ecommerce_and_blog`):**
   - Merchants with both entitlements see a 1-click **Workspace Switcher** in their top navigation (`Ecommerce Admin` ⇄ `Blog Admin` ⇄ `Live Website`), using `POST /api/v1/auth/sso/handoff` verified against `EntitlementsService`.

---

## 4. Redis Key Namespace & BullMQ Queue Topology

Every Redis key follows a strict, collision-proof naming convention:

| Namespace Pattern | Purpose | TTL / Eviction |
|---|---|---|
| `platform:domain:{hostname}` | Verified hostname → `{ tenant_id, slug, db_name, cluster_id, status, routing_mode }` | 300s (invalidated on domain change) |
| `platform:sso:{code}` | Single-use cross-app workspace switch exchange token | 60s (deleted on first read) |
| `platform:subscriptions:{tenant_id}` | Active subscription summary & grace-period state | 180s |
| `tenant:{tenant_id}:entitlements` | Resolved effective entitlements JSON object | 300s (invalidated on plan/add-on/override change) |
| `tenant:{tenant_id}:store_config` | Public storefront & theme configuration payload | 300s |
| `tenant:{tenant_id}:products:{hash}` | Cached public catalog listing queries | 120s |
| `tenant:{tenant_id}:blog:{slug}` | Cached published article payload | 300s |
| `tenant:{tenant_id}:ratelimit:{ip}:{route}` | Sliding-window API rate-limit bucket | 60s |
| `lock:provisioning:{tenant_id}` | Distributed Redlock preventing concurrent provisioning runs | 300s |
| `lock:checkout:{tenant_id}:{idempotency_key}` | Distributed checkout idempotency lock preventing double orders | 900s |

### BullMQ Queues
- `tenant-provisioning`: 23-step idempotent tenant onboarding & DB creation saga (exponential backoff, DLQ).
- `domain-verification`: Periodic DNS TXT/CNAME verification, registrar registration sync, and SSL status polling.
- `cache-invalidation`: Purges `tenant:{tenant_id}:*` Redis keys and dispatches HMAC-signed `POST /api/revalidate` webhooks to Repo 3 (`tenant-ecommerce-storefront`) and Repo 4 (`tenant-blog-frontend`).
- `notifications`: Asynchronous transactional email & in-app alert delivery.
- `usage-metering`: Periodic reconciliation of product counts, blog post counts, storage bytes, and API call quotas.
- `tenant-export-and-cleanup`: GDPR data export archives and post-retention tenant DB archival/deprovisioning.

---

## 5. Signed On-Demand ISR Cache Invalidation Bus

When any merchant mutates a product, inventory count, blog article, theme setting, navigation menu, or custom domain:
1. The NestJS service commits the write to `tenant_{id}_{slug}`.
2. It immediately deletes matching `tenant:{tenant_id}:*` keys in Redis.
3. It enqueues a `cache-invalidation` BullMQ job carrying `{ tenant_id, tags: ['products', 'product:slug-x'], paths: ['/products/slug-x'] }`.
4. The worker signs the JSON payload with `HMAC-SHA256(REVALIDATION_SECRET)` (`X-Shopnix-Signature`, `X-Shopnix-Timestamp`) and POSTs to Repo 3 and/or Repo 4's `/api/revalidate` route handler, calling Next.js `revalidateTag()` for instant edge freshness.

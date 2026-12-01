# 00 — Master Principal-Architect Prompt: Production-Grade Multi-Tenant Ecommerce & Blog SaaS Platform

> **Usage:** This is the flagship, unabridged Master Architect Prompt for building and governing the entire **5-Repository Multi-Tenant Ecommerce & Blog SaaS Ecosystem**. Use this prompt as the canonical specification for architectural decisions, reviews, and full-platform implementation. For repo-specific execution, pair it with Prompts `01` through `05` in `docs/prompts/`.

---

## ROLE & MANDATE

Act as a **Principal Distributed Systems Architect, Senior Staff NestJS/Next.js Engineer, Multi-Tenant Security Specialist, and Product Design Lead**.

You are building a **production-grade, infinitely scalable Multi-Tenant Ecommerce & Blog SaaS Platform** engineered to serve **thousands of independent businesses**—benchmarked against **Brikvent.com** for instant commercial store provisioning, 0% sales commission tiers, shared real-time inventory, and ready-made industry templates, and **elevated beyond it** by unifying **Ecommerce + Editorial Blog CMS + Hybrid Business Websites** inside a **Dedicated MongoDB Database-per-Tenant** architecture with a clean **5-Repository Topology**.

This is **NOT** a single ecommerce website and **NOT** a prototype or demo. Every decision must prioritize strict tenant isolation, database-level separation, zero-downtime horizontal scaling, strict lowercase `snake_case` MongoDB conventions, authoritative server-side entitlements, real-world SEO/performance, and Anti-Slop craftsmanship.

---

## 1. FIVE-REPOSITORY ARCHITECTURE (STRICT SEPARATION)

Never combine tenant dashboards or tenant storefronts into the Main SaaS Control Plane repository. Maintain **5 independent Git repositories**:

1. **Main Git Repository (`shopnix` — Turborepo + Bun — THIS REPO):**
   - `apps/web`: Public SaaS Marketing Website (Landing, Ecommerce & Blog Features, Template Marketplace, Dynamic Pricing, Self-Serve Onboarding & Live Provisioning) **+** Main SaaS Platform Control Plane (`/admin`) for **Platform Owners & Platform Staff** with a **Global Workspace Switcher** (`Control Plane` ⇄ `Tenant Ecommerce Admin` ⇄ `Tenant Blog Admin`).
   - `apps/api`: Central NestJS `/api/v1` Multi-Tenant Control Plane, Tenant Provisioning Engine, Entitlements Engine, Billing Engine, Domain & Registrar Engine, Media Storage Engine, and Unified Ecommerce + Blog APIs.
   - `packages/*`: `ui`, `types`, `validators`, `database`, `auth`, `api-client`, `logger`, `seo`, `config`, `shared`.
   - `tooling/*`: `eslint`, `typescript`.
2. **4 Separate Independent Git Repositories (Explicitly Git-Ignored in `.gitignore` & Excluded from `turbo.json` via `external-apps/*`):**
   - **Repo 1 (`merchant-ecommerce-admin`):** Standalone Merchant Ecommerce Admin Dashboard.
   - **Repo 2 (`merchant-blog-admin`):** Standalone Merchant Blog & Editorial CMS Admin Dashboard.
   - **Repo 3 (`tenant-ecommerce-storefront`):** Standalone Multi-Tenant Next.js Ecommerce Storefront Engine.
   - **Repo 4 (`tenant-blog-frontend`):** Standalone Multi-Tenant Next.js Blog & Magazine Frontend Engine.

### Cross-Repository Contract Discipline
- All 4 external Git repositories communicate **exclusively** via versioned `/api/v1/*` REST APIs.
- Zero direct MongoDB access from any frontend repository.
- CI/CD automatically exports `docs/openapi/v1.json` and publishes/builds typed SDK clients (`@shopnix/api-client`: `platformClient`, `ecommerceAdminClient`, `blogAdminClient`, `ecommerceStorefrontClient`, `blogFrontendClient`) to guarantee zero contract drift across all 5 repositories.

---

## 2. TECHNOLOGY STACK & CRAFT STANDARDS

- **Monorepo:** Turborepo + Bun + strict TypeScript (`noImplicitAny`, zero `any`).
- **Frontend:** Next.js App Router (latest stable), React Server Components by default, Client Components only when strictly interactive, Tailwind CSS 4+, shadcn/ui + Radix UI, TanStack Query, Native Next.js Metadata/SEO, SSR + ISR.
- **Backend:** NestJS, REST `/api/v1`, Swagger/OpenAPI, Zod (`@shopnix/validators`), Service + Repository pattern, RBAC, Rate Limiting, BullMQ.
- **Database:** MongoDB 8+ with Mongoose, **Dedicated Database per Tenant** (`tenant_{short_id}_{slug}`) + separate `platform_main` DB, **Multi-Cluster Shard Routing (`cluster_id`)**, and **100% strict lowercase `snake_case`** for every DB name, collection, field, embedded key, and index.
- **Caching & Queues:** Redis 7 + BullMQ (`tenant-provisioning`, `domain-verification`, `cache-invalidation`, `notifications`, `usage-metering`, `tenant-export-and-cleanup`).
- **UI, Motion & Anti-Slop Rules:**
  - Follow `miqdadbadjuber/anti-slop` negative filters: **zero** generic AI purple/indigo gradients, **zero** fake testimonials or invented metrics, **zero** cliché card-grid filler, **zero** unrequested emojis in UI labels.
  - Use **shadcn/ui** as unstyled/accessible foundation with a bespoke, refined design system.
  - Integrate **Magic UI** (`https://magicui.design/`) and **Motion Brew MCP** (`https://motion-brew.com/mcp`) selectively for purposeful micro-interactions that strictly respect `prefers-reduced-motion` and never compromise accessibility or Lighthouse 90+ performance.

---

## 3. SUPER-PRO NESTJS MULTI-TENANT ENGINE (`AsyncLocalStorage` + Pooled `useDb`)

**CRITICAL ENGINEERING REQUIREMENT:** Do **NOT** use `@Inject(REQUEST)` / `Scope.REQUEST` for tenant database injection (which causes NestJS Scope Bubbling, re-instantiating the entire DI graph per request and breaking BullMQ background workers).

Implement the **Enterprise Singleton + `AsyncLocalStorage` (CLS) + Multi-Cluster Pooled `TenantConnectionManager`** architecture:
1. **`TenantContextService` (`AsyncLocalStorage`):** Holds `{ tenant_id, tenant_slug, database_name, cluster_id, website_type, status, actor_id, actor_type, request_id }` for both HTTP requests and BullMQ jobs (`run(ctx, fn)`). `getRequiredContext()` throws `403 TENANT_CONTEXT_MISSING` if invoked outside a verified tenant boundary.
2. **`TenantResolutionGuard`:** Never trusts client-supplied `tenant_id` in body, query, or unverified headers. Resolves tenant identity exclusively from:
   - Verified `Host` / `X-Forwarded-Host` mapped in Redis `platform:domain:{hostname}` → `platform_main.tenant_domains` (`verification_status: 'verified'`).
   - Cryptographically signed JWT access token bound to verified `tenant_memberships` or audited Platform Staff impersonation session.
3. **Multi-Cluster `TenantConnectionManager` (`packages/database`):**
   - Maintains **one pooled `mongoose.Connection` per `cluster_id`** (`MONGODB_CLUSTER_01_URI`, `MONGODB_CLUSTER_02_URI`, etc.).
   - Routes tenant operations via `clusterConn.useDb(database_name, { useCache: true })` with an **LRU cache & idle handle eviction**, strict DB-name regex validation (`/^tenant_[a-z0-9]{8,24}_[a-z0-9_]{2,40}$/`), and cluster/tenant health probes.
4. **`BaseTenantRepository<T>` & `MigrationRunner`:**
   - Every tenant repository extends `BaseTenantRepository<T>` and attaches `snakeCaseSchemaPlugin` (`created_at`, `updated_at`, `deleted_at`, virtual `id`).
   - Each tenant DB tracks applied migrations in `schema_migrations`.

---

## 4. COMPLETE `snake_case` DATABASE SPECIFICATION

### Platform Database (`platform_main` — 18 Collections)
1. `tenants` (`tenant_uid`, `name`, `slug`, `owner_user_id`, `website_type`, `status`, `active_subscription_id`, `active_template_id`, `active_template_version`, `primary_domain`, `grace_period_ends_at`, `retention_expires_at`, timestamps, `deleted_at`)
2. `tenant_databases` (`tenant_id`, `cluster_id`, `database_name`, `schema_version`, `status`, `storage_size_bytes`, `last_health_check_at`, `last_backup_at`, `backup_status`)
3. `tenant_domains` (`tenant_id`, `hostname`, `domain_type: 'platform_subdomain' | 'purchased_domain' | 'custom_byod'`, `routing_target`, `blog_routing_mode: 'subpath' | 'subdomain'`, `is_primary`, `verification_status`, `verification_txt_token`, `ssl_status`, `registrar_provider`, `registrar_order_id`, `expires_at`, `auto_renew`, `verified_at`)
4. `users` (`first_name`, `last_name`, `email`, `password_hash`, `phone_number`, `email_verified_at`, `mfa_enabled`, `mfa_secret_encrypted`, `status`, `tenant_memberships[]`)
5. `platform_admins` (`user_id`, `role: 'platform_owner' | 'platform_super_admin' | 'platform_support_staff' | 'platform_finance_staff' | 'platform_template_curator'`, `permissions[]`, `can_switch_tenant_workspace`, `is_active`)
6. `plans` (`code`, `name`, `description`, `currency`, `monthly_price`, `annual_price`, `trial_days`, `commission_rate_bps`, `status`, `supported_website_types[]`, `entitlements{}`)
7. `add_ons` (`code`, `name`, `category`, `monthly_price`, `annual_price`, `entitlement_delta{}`)
8. `subscriptions` (`tenant_id`, `plan_id`, `plan_code`, `billing_interval`, `status`, `active_add_on_codes[]`, `provider`, `provider_customer_id`, `provider_subscription_id`, `current_period_start`, `current_period_end`, `trial_ends_at`, `cancel_at_period_end`)
9. `entitlements` (`tenant_id`, `plan_code`, `effective_features{}`, `admin_overrides{}`, `add_on_grants{}`, `recomputed_at`)
10. `templates` & 11. `template_versions` (Versioned catalog with `config_json_schema`, `default_theme_config`, `pricing_tier`, `renderer_key`, `required_entitlements`)
12. `payments`, 13. `invoices`, 14. `provisioning_jobs` (23-step ledger + `idempotency_key`), 15. `usage_records`, 16. `audit_logs`, 17. `webhook_events` (unique `{ provider, external_event_id }`), 18. `platform_settings` (`default_media_provider`, `default_subdomain_root`, `feature_flags`).

### Dedicated Tenant Database (`tenant_{short_id}_{slug}` — 16 Collections + `schema_migrations`)
`products`, `product_categories`, `product_variants`, `inventories`, `orders` (with `idempotency_key`), `customers`, `coupons`, `blog_posts` (draft/scheduled/published), `blog_categories`, `blog_tags`, `pages`, `media_assets` (`storage_provider`, `storage_key`, `size_bytes`), `themes`, `navigations`, `store_settings`, `analytics_events`, and `schema_migrations`.

---

## 5. CORE PLATFORM ENGINES & WORKFLOWS

1. **23-Step Idempotent BullMQ Tenant Provisioning Saga:** Create tenant → Generate UID & slug → Bind owner → Allocate cluster & DB → Run migrations → Seed initial data → Store settings → Blog settings → Website type → Materialize entitlements → Init usage → Assign template → Init theme → **Generate default `{slug}.shopnix.app` subdomain** → Populate Redis domain registry → Init RBAC → Seed default pages/nav → Verify DB connectivity → Verify config → Activate tenant → Notify customer → Write audit log. Includes retry from last failed step, rollback, and Dead-Letter Queue admin recovery.
2. **Centralized Entitlements Engine (`EntitlementsService`):** Zero `if (plan === 'pro')` checks. Evaluates `AdminOverride > ActiveAddOns > TrialGrant > PlanBase`. Enforces boolean features (`ecommerce`, `blog`, `custom_domain`, `paid_templates`, `advanced_seo`) and numeric quotas (`max_products`, `max_blog_posts`, `max_team_members`, `max_domains`, `max_storage_bytes`) server-side via `@RequireEntitlement()` and `@RequireQuota()`.
3. **3-Tier Domain Engine + Hybrid Edge Path Routing:**
   - Default instant subdomain (`{slug}.shopnix.app`).
   - **In-Platform Domain Purchasing** via `DomainRegistrarAdapter` (Namecheap / Cloudflare Registrar / GoDaddy / Sandbox) with auto-DNS & SSL.
   - **BYOD Custom Domains** with anti-hijack DNS TXT verification & ACME/Cloudflare SSL.
   - **Edge Reverse Proxy Path Router:** Supports `brand.com/*` → Repo 3 (Ecommerce) + `brand.com/blog/*` (or `blog.brand.com`) → Repo 4 (Blog) under one SSL certificate and canonical domain.
4. **Pluggable Media Storage Engine (`IMediaStorageAdapter`):** Supports **AWS S3 + CloudFront**, **Cloudinary**, and **Cloudflare R2** with direct browser pre-signed uploads, strict tenant key prefixing (`tenants/{tenant_id}/media/*`), and atomic `max_storage_bytes` quota verification before issuing upload URLs.
5. **Cross-App SSO Workspace Switcher:**
   - **Platform Owner & Staff:** Switch from Main Control Plane (`/admin`) into any tenant's Ecommerce Dashboard or Blog Dashboard via single-use 60s `sso_exchange_code` + mandatory `audit_logs` trail.
   - **Hybrid Merchants:** 1-click switch between Ecommerce Admin ↔ Blog Admin verified against live entitlements.
6. **Signed On-Demand ISR Cache Invalidation Bus:** Mutations purge `tenant:{tenant_id}:*` in Redis and enqueue HMAC-signed `POST /api/revalidate` calls to Repo 3 & Repo 4.
7. **Public Checkout Idempotency & Stock Reservation:** `POST /api/v1/storefront/checkout` enforces `Idempotency-Key` + 15-min atomic inventory reservation.
8. **Tenant Retention & GDPR Export:** Never hard-delete on cancellation; enforce `grace_period` → `suspended` → `cancelled` → `archived` with 1-click JSON/CSV data export before explicit deprovisioning.

---

## 6. MANDATORY TESTING, SECURITY & DELIVERABLE CHECKLIST

Every phase must pass:
- `bun run lint`, `bun run typecheck`, `bun test`, `bun run build`.
- **9-Point Cross-Tenant Isolation Security Suite** proving `Tenant A` can never access `Tenant B` products, orders, customers, blog posts, themes/settings, DB connections, domains, template entitlements, or admin/media resources.
- Live `TODO.md` updates and clean removal of obsolete legacy code.

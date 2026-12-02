# Shopnix — 15-Phase Production Multi-Tenant SaaS Master Tracker

This tracker is the single source of truth for progress across all 15 implementation phases. Every completed task must be checked off and every blocker documented.

---

## Phase 1 — Architecture, Docs Reset & Master Prompt Suite
- [x] Purge all 13 legacy single-DB / EcomDrive documentation files
- [x] Configure `.gitignore` & `turbo.json` to isolate the 4 external Git repositories (`external-apps/*`)
- [x] Author `docs/VISION_AND_GOALS.md` (Brikvent.com benchmark + Blog CMS + 5-Repo model)
- [x] Author `docs/ARCHITECTURE.md` (5-Repo topology, SSO Workspace Switcher, Redis/BullMQ, ISR Invalidation)
- [x] Author `docs/NESTJS_TENANT_ENGINE.md` (`AsyncLocalStorage` + Multi-Cluster Pooled `useDb` + LRU Cache)
- [x] Author `docs/DATABASE.md` (18 Platform + 16 Tenant strict `snake_case` MongoDB schemas & indexes)
- [x] Author `docs/API.md` (Versioned `/api/v1` OpenAPI contracts across all 5 apps)
- [x] Author `docs/PROVISIONING_AND_LIFECYCLE.md` (23-step idempotent BullMQ saga & retention policy)
- [x] Author `docs/SUBSCRIPTIONS_AND_ENTITLEMENTS.md` (Dynamic plans, add-ons, entitlements, billing adapter)
- [x] Author `docs/TEMPLATE_AND_THEME_ARCHITECTURE.md` (Free/Paid Template Marketplace & safe JSON themes)
- [x] Author `docs/CUSTOM_DOMAINS_AND_SEO.md` (Default subdomain, Domain Purchase, BYOD, Hybrid Edge Routing)
- [x] Author `docs/MEDIA_STORAGE_AND_CDN.md` (AWS S3 / R2 / Cloudinary pluggable adapters + quota guard)
- [x] Author `docs/SECURITY_AND_ISOLATION_TESTING.md` & `docs/DEVOPS_AND_DEPLOYMENT.md`
- [x] Author 6-file Principal-Architect Master Prompt Suite in `docs/prompts/`
- [x] Update `.agent/rules/` with Anti-Slop, strict `snake_case`, and 5-Repo Multi-Tenant rules

## Phase 2 — Monorepo Restructuring & Core Shared Packages
- [x] Align `packages/database` (`snakeCaseSchemaPlugin`, Multi-Cluster `TenantConnectionManager`, `TenantContextStore`, `TenantMigrationRunner` + unit tests)
- [x] Align `packages/auth` (Platform & Tenant RBAC permission matrix, constant-time HMAC signing/verification + unit tests)
- [x] Align `packages/seo` (Domain-aware canonicals, Product & BlogPosting JSON-LD + unit tests)
- [ ] Align `packages/logger` (Pino structured telemetry with `tenant_id` & PII redaction)
- [ ] Align `packages/ui` (Anti-Slop Radix/shadcn + Tailwind CSS 4 primitives)
- [ ] Align `packages/types`, `packages/validators`, `packages/api-client`, `packages/config`, `packages/shared`, `tooling/*`
- [ ] Configure GitHub Actions CI/CD (`.github/workflows/ci.yml`)

## Phase 3 — Platform Authentication, RBAC & Cross-App SSO Switcher
- [ ] Implement `platform_main.users` & `platform_main.platform_admins` schemas (`snake_case`)
- [ ] Implement HttpOnly/SameSite Refresh Token Rotation, Email Verification, Password Reset, MFA
- [ ] Implement Platform Owner & Staff RBAC (`platform_owner`, `platform_super_admin`, `platform_support_staff`, etc.)
- [x] Implement `SsoWorkspaceSwitcherService` (`POST /platform/tenants/:tenant_id/switch-session`) single-use 60s SSO switch codes

## Phase 4 — Super-Pro NestJS Tenant Registry, Resolution & Connection Manager
- [x] Implement `TenantContextService` (`AsyncLocalStorage` CLS)
- [x] Implement `TenantDatabaseService` & Multi-Cluster `TenantConnectionManager` (pooled `useDb`, LRU cache, eviction, health checks)
- [x] Implement `TenantRegistryService` (`tenants`, `tenant_databases`, `tenant_domains` strict `snake_case` schemas)
- [x] Implement `TenantResolutionInterceptor` (Verified Hostname + JWT resolution; zero client `tenant_id` trust)
- [x] Implement `TenantMigrationRunner` & initial v1 per-tenant Ecommerce + Blog collections/indexes

## Phase 5 — 23-Step BullMQ Tenant Provisioning & Lifecycle
- [x] Implement `provisioning_jobs` 23-step idempotent ledger & `TenantProvisioningService` saga (`POST /platform/tenants/provision`, default `{slug}.shopnix.app` subdomain, per-tenant migrations, retry-safe step tracking)
- [ ] Wire external BullMQ Redis worker queue & distributed Redlock wrapper for horizontal API replicas
- [ ] Implement Tenant Lifecycle transitions (`grace_period`, `suspended`, `cancelled`, `archived`, GDPR export)

## Phase 6 — Dynamic Plans, Bundles, Add-Ons & Entitlements Engine
- [x] Implement `plans`, `add_ons`, `entitlements`, `usage_records` strict `snake_case` modules
- [x] Implement authoritative `EntitlementsService`, pure `mergeEntitlements` evaluator, and `@RequireEntitlement()` + `EntitlementGuard`
- [ ] Implement Redis entitlement caching & instant invalidation on plan/override changes

## Phase 7 — Provider-Agnostic Billing & Payments
- [x] Implement `subscriptions` & `webhook_events` schemas + `BillingService` (checkout/upgrade + HMAC-SHA256 signed idempotent webhooks + automatic entitlement reconciliation)
- [ ] Add concrete external payment provider adapters (Stripe, SSLCommerz/bKash)

## Phase 8 — Template Marketplace & Safe Theme Configuration
- [x] Implement `templates` & `template_versions` registry with Free/Paid/Plan-Exclusive server-side access enforcement (`TemplateMarketplaceService` + `/public/templates` + `/platform/templates`)
- [ ] Implement JSON-Schema validated tenant `themes` module with non-destructive version upgrades

## Phase 9 — Unified Merchant APIs (Ecommerce + Blog + Media + Domains + Visitor Analytics)
- [ ] Implement Tenant-DB Ecommerce modules (`products`, `product_categories`, `product_variants`, `inventories`, `orders` with Checkout Idempotency, `customers`, `coupons`, `store_settings`)
- [x] Implement Tenant-DB Editorial Blog & CMS module (`blog_posts` + `@RequireEntitlement('module_blog')` + Signed ISR Revalidation)
- [x] Implement Pluggable `MediaStorageAdapter` (AWS S3, Cloudflare R2, Cloudinary) + Atomic Storage Quota Guard & Cross-Tenant Key Prefix check
- [x] Implement 3-Tier `DomainsModule` (Default `*.shopnix.app`, In-Platform Domain Search/Purchase, BYOD TXT/DNS Verification, Primary Canonical Promotion)
- [x] Implement Signed On-Demand ISR Cache Invalidation Bus (`CacheInvalidationService`)
- [x] Implement Tenant-Isolated Real-Time Visitor Analytics Engine (`VisitorAnalyticsModule`) & Atomic Prepaid Credits Wallet (`CreditsModule`)

## Phase 10 — Main SaaS Public Website & Super-Admin Control Plane (`apps/web`)
- [ ] Build SEO-optimized Public SaaS Website (Landing, Ecommerce/Blog Features, Template Marketplace, Pricing, Onboarding)
- [ ] Build Main SaaS Control Plane (`/admin`) with Tenant Management, Plan Builder, Template Admin, Billing, Domains, Jobs Monitor & **Global Workspace Switcher**

## Phase 11 — External Git Repos 1 & 2 (Merchant Ecommerce Admin & Merchant Blog Admin)
- [ ] Initialize separate Git repo `merchant-ecommerce-admin` consuming `@shopnix/api-client`
- [ ] Initialize separate Git repo `merchant-blog-admin` consuming `@shopnix/api-client`

## Phase 12 — External Git Repos 3 & 4 (Tenant Ecommerce Storefront & Tenant Blog Frontend)
- [ ] Initialize separate Git repo `tenant-ecommerce-storefront` (Hostname resolution + Ecommerce Templates + SEO)
- [ ] Initialize separate Git repo `tenant-blog-frontend` (Hostname/Subpath resolution + Editorial Templates + RSS/SEO)

## Phase 13 — 3-Tier Custom Domains, Domain Registrar & Hybrid Edge Routing
- [ ] Implement Default `*.shopnix.app` Subdomain provisioning
- [ ] Implement `DomainRegistrarAdapter` (In-Platform Domain Search & Purchase)
- [ ] Implement BYOD TXT/CNAME Verification, SSL automation & Hybrid Edge Path Router (`brand.com/blog`)

## Phase 14 — Comprehensive Testing & 9-Point Cross-Tenant Isolation Audit
- [ ] Unit, Integration & E2E test suites
- [ ] Automated 9-Point Cross-Tenant Isolation Security Suite (`Tenant A` vs `Tenant B`)

## Phase 15 — Production Deployment, Monitoring & Launch Readiness
- [ ] Production Docker/Kubernetes/Cloudflare Edge deployment manifests
- [ ] Monitoring, alerting, backup/restore drills, Lighthouse 90+ verification & final launch sign-off

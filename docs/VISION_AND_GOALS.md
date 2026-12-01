# Shopnix — Product Vision, Competitive Strategy & Platform Goals

## 1. Executive Vision
Shopnix is a **production-grade, multi-tenant Ecommerce & Blog SaaS Platform** engineered to serve thousands of independent businesses from a single central control plane while enforcing **strict database-per-tenant isolation**.

Rather than being a single online store, Shopnix is an entire **SaaS Operating System** where any business, brand, creator, or publisher can:
1. Subscribe to a dynamic plan (`free`, `starter`, `basic`, `pro`, `business`, `enterprise`, or `custom`).
2. Choose their website mode:
   - **Ecommerce Only** (`ecommerce_only`)
   - **Blog / Publication Only** (`blog_only`)
   - **Combined Ecommerce + Blog** (`ecommerce_and_blog`)
   - **Business Website + Ecommerce** (`business_with_ecommerce`)
   - **Business Website + Blog** (`business_with_blog`)
3. Pick a free, paid, or plan-exclusive frontend template from the **Template Marketplace**.
4. Launch instantly on a **default platform subdomain** (`{slug}.shopnix.app`), **buy a custom domain directly inside Shopnix**, or **connect an existing domain (BYOD)** with automated DNS verification & SSL.
5. Manage their store and/or blog from decoupled, entitlement-aware admin panels—while **Platform Owners and Platform Staff** govern the entire multi-tenant ecosystem, subscriptions, provisioning, billing, templates, and domains from the **Main SaaS Platform Control Plane**.

---

## 2. Competitive Benchmark: Inspired by Brikvent.com — Evolved for Global Ecommerce + Editorial Scale

| Dimension | Brikvent.com Benchmark | Shopnix Production SaaS Architecture |
|---|---|---|
| **Core Scope** | Ecommerce Storefront + POS + Shared Inventory + COD/Courier | **Unified Ecommerce + Editorial Blog CMS + Hybrid Business Websites** in one tenant architecture |
| **Tenant Isolation** | Cloud multi-tenant storefront & subdomains | **Dedicated MongoDB Database per Tenant (`tenant_{id}_{slug}`)** with **Multi-Cluster Shard Routing** & strict `snake_case` schemas |
| **Application Topology** | Monolithic tenant app | **5 Independent Repositories:** Main SaaS Control Plane + 4 Git-Ignored External Repos (Ecommerce Admin, Blog Admin, Ecommerce Storefront, Blog Frontend) |
| **Domain Experience** | Subdomains + Custom domains | **3-Tier Domain Engine:** Instant Default Subdomain (`*.shopnix.app`) + **In-Platform Domain Purchasing** + BYOD Custom Domain + Hybrid Edge Path Routing (`brand.com/blog`) |
| **Monetization & Plans** | 0% commission monthly/annual tiers | **Dynamic Plan + Feature Bundle + Add-on Entitlements Engine** (server-side enforced, zero hardcoded plan checks) |
| **Template Economy** | Built-in store themes | **Versioned Free & Paid Template Marketplace** with JSON-Schema Theme Configs & safe zero-JS-injection rendering |
| **Media & CDN** | Hosted store media | **Pluggable Storage Adapters (AWS S3, Cloudflare R2, Cloudinary)** with pre-signed direct uploads & atomic storage quotas |
| **Workspace Switching** | Single merchant dashboard | **Unified SSO Workspace Switcher** allowing Platform Owners/Staff (audited) & Hybrid Merchants to switch seamlessly between Control Plane, Ecommerce Admin, and Blog Admin |

---

## 3. The 5-Repository Product Boundary

1. **Main Git Repository (`shopnix` — Turborepo + Bun):**
   - **Public SaaS Website:** High-converting landing page, Ecommerce & Blog feature showcases, Template Marketplace, Pricing & Add-ons, Self-Serve Onboarding & Live 23-Step Provisioning Tracker, Docs, Legal.
   - **Main SaaS Platform Control Plane (`/admin`):** Platform Owner & Staff dashboard for Tenant Lifecycle, Provisioning Jobs, Plans & Entitlements, Template Marketplace Governance, Domain & Registrar Control, Billing/Invoices, System Health, Audit Logs, and **Global Workspace Switcher**.
   - **Central NestJS Multi-Tenant API (`/api/v1`):** Authoritative backend powering all 5 applications via versioned OpenAPI contracts.
2. **External Git Repo 1 (`merchant-ecommerce-admin` — Git-Ignored):** Dedicated Merchant Ecommerce Operations Dashboard.
3. **External Git Repo 2 (`merchant-blog-admin` — Git-Ignored):** Dedicated Merchant Blog & Editorial CMS Dashboard.
4. **External Git Repo 3 (`tenant-ecommerce-storefront` — Git-Ignored):** Dedicated Multi-Tenant Next.js Ecommerce Storefront Engine.
5. **External Git Repo 4 (`tenant-blog-frontend` — Git-Ignored):** Dedicated Multi-Tenant Next.js Blog & Magazine Frontend Engine.

---

## 4. Eighteen Non-Negotiable Production Pillars
1. Strict tenant isolation (zero cross-tenant leakage).
2. Dedicated MongoDB database per tenant (`snake_case` everywhere) with multi-cluster routing.
3. Authoritative server-side subscription & entitlements engine.
4. Flexible modular plans, bundles, and add-ons (0% sales commission option).
5. Free, paid, and plan-exclusive Template Marketplace.
6. Unified Ecommerce & Blog within the same tenant database.
7. Separate Git repositories for Ecommerce Admin, Blog Admin, Ecommerce Storefront, and Blog Frontend.
8. API-driven, schema-validated theme & template rendering (zero arbitrary customer JS).
9. Central SaaS Control Plane with audited Platform Owner/Staff Workspace Switching.
10. 23-step idempotent asynchronous BullMQ tenant provisioning.
11. Instant default subdomains + in-platform domain purchasing + BYOD custom domains with Edge path routing.
12. Pluggable media storage (AWS S3 / Cloudflare R2 / Cloudinary) with atomic quota checks.
13. Signed on-demand Next.js ISR & Redis cache invalidation bus.
14. Real-world Lighthouse 90+ performance & domain-aware canonical SEO.
15. Defense-in-depth security (HttpOnly/SameSite rotation, RBAC, NoSQL/SSRF/IDOR/Webhook replay protection).
16. Anti-Slop UI & Engineering standards (zero generic AI tropes, strict TypeScript, <500-line modules).
17. Automated unit, integration, E2E, and 9-point cross-tenant security isolation test suites.
18. Production DevOps (Docker, CI/CD, OpenAPI SDK generation, monitoring, backups, GDPR export).

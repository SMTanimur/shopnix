# 02 — Build Prompt: Merchant Ecommerce Admin Panel (Separate Git Repository 1)

> **Target Repository:** Independent Git Repository `merchant-ecommerce-admin` (Git-ignored in Main SaaS Turborepo under `external-apps/merchant-ecommerce-admin` or standalone repo).
> **Backend Dependency:** Communicates **exclusively** with the Central NestJS API (`/api/v1/merchant/ecommerce/*`, `/api/v1/merchant/*`, `/api/v1/auth/sso/*`) via versioned `@shopnix/api-client`. **Zero** direct MongoDB access.

---

## 1. Application Purpose & Architectural Rules
Build a fast, executive, Anti-Slop **Merchant Ecommerce Admin Dashboard** in **Next.js App Router + React + TypeScript + Tailwind CSS 4 + shadcn/ui + Radix UI + TanStack Query**.

### Non-Negotiable Rules
1. **Entitlement-Aware UI + Server Enforcement:** Fetch `GET /api/v1/merchant/entitlements` on session hydration. Render only enabled modules and display real-time quota meters (`products`, `orders`, `storage_bytes`, `domains`, `team_members`). If `entitlements.ecommerce === false`, display a clean upgrade prompt to attach the Ecommerce Bundle.
2. **Unified Workspace Switcher in Header:**
   - Displays `[Ecommerce Admin (Active)]` ⇄ `[Switch to Blog Admin]` (calls `POST /api/v1/auth/sso/handoff` with `target_app: 'blog_admin'` if `entitlements.blog === true`, otherwise opens inline Add-On Upgrade Drawer) + `[View Live Store]`.
   - If opened via **Platform Owner / Platform Staff Impersonation**, render a persistent high-contrast top banner: *"Platform Staff Support Session — Viewing Tenant: {tenant_name} • [Return to SaaS Control Plane]"*.
3. **Strict `snake_case` API Contracts & Strict TypeScript:** Zero `any`, Server Components by default, Client Components isolated to interactive forms/tables, modules <500 lines.
4. **Anti-Slop Design + Motion Brew / Magic UI:** Clean hierarchy, `tabular-nums` on all prices/stock/metrics, accessible dark & light mode, responsive tables/drawers, skeleton loaders, crisp empty/error states, `prefers-reduced-motion` compliant.

---

## 2. Required Modules & Pages

### A. Operations Dashboard (`/`)
- Real-time Ecommerce KPIs (Gross Revenue, Net Collected, Orders Today/30d, Conversion Rate, AOV, Low-Stock SKUs).
- Revenue & Order Trajectory charts, Recent Orders queue, Quick Actions (+ New Product, + Create Coupon, View Live Store), Quota Usage summary widget.

### B. Catalog, Variants & Shared Inventory (`/products`, `/categories`, `/inventory`)
- **Products:** Paginated table with search, status filters (`draft`, `active`, `archived`), bulk actions, duplicate, and Two-Column Product Builder (Pricing, Margin calculator, SKU/Barcode, SEO metadata, Variant option matrix generator).
- **Product Categories:** Hierarchical category tree with slugs, images, and SEO fields.
- **Inventory Ledger:** Multi-warehouse stock table (`quantity_on_hand`, `quantity_reserved`, `low_stock_threshold`), manual stock adjustment modal, and audit movement history.

### C. Orders, Customers & Promotions (`/orders`, `/customers`, `/coupons`)
- **Orders:** Status workflow tabs (`pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`), Order Detail view with line items, shipping address, payment status, timeline audit trail, staff notes, and printable invoice.
- **Customers:** Customer CRM directory with Lifetime Value (LTV), order count, return-risk flags, and customer dossier.
- **Discounts & Coupons:** Percentage/fixed coupons, minimum order rules, usage caps, active date windows.

### D. Website, Theme, Media & 3-Tier Domain Management (`/theme`, `/media`, `/domains`, `/navigation`, `/pages`)
- **Theme & Template Manager:** Browse/switch/upgrade templates from Marketplace (respecting entitlements), customize colors, typography, logo, favicon, header/footer, and drag/reorder declarative `homepage_sections` validated against the template's JSON schema.
- **Media Library (AWS S3 / R2 / Cloudinary):** Direct browser uploads using `POST /api/v1/merchant/media/upload-intent` → Direct upload to pre-signed URL / Cloudinary → `confirm`, with real-time storage quota bar (`usage.storage_bytes / max_storage_bytes`).
- **3-Tier Domain Manager:**
  - View active default subdomain (`{slug}.shopnix.app`).
  - **Buy a Domain:** Search availability & purchase a custom domain directly inside Shopnix.
  - **Connect Own Domain (BYOD):** Step-by-step TXT/CNAME DNS instructions, 1-click Verify DNS button, SSL status indicator, and Primary Domain toggle.

### E. Store Settings, Team RBAC, Notifications & Subscription (`/settings/*`, `/team`, `/subscription`)
- Ecommerce Settings: Store profile, shipping zones/rates, tax configuration, checkout settings, payment gateways.
- Team & Roles: Invite staff (`admin`, `editor`, `staff`, custom roles) up to `max_team_members`.
- Subscription & Usage: Current plan, renewal date, invoice downloads, add-on upgrades (including 1-click Blog Module add-on), and usage meters.
- SSO Callback Route (`/sso/callback`): Exchanges single-use `code` via `POST /api/v1/auth/sso/exchange` and hydrates HttpOnly session.

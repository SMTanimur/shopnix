# Shopnix — Versioned REST API Contract Specification (`/api/v1`)

## 1. Global API Conventions
- **Base Prefix:** `/api/v1`
- **Field Casing:** All JSON request/response payloads strictly use lowercase `snake_case`.
- **Standard Success Envelope:**
  ```json
  { "success": true, "data": {}, "meta": { "page": 1, "limit": 20, "total": 100, "total_pages": 5 } }
  ```
- **Standard Error Envelope:**
  ```json
  { "success": false, "status_code": 403, "error_code": "ENTITLEMENT_REQUIRED", "message": "Your plan does not include custom domains.", "request_id": "req_01hx...", "timestamp": "2026-12-01T15:00:00.000Z" }
  ```
- **Idempotency Header:** `Idempotency-Key` required on checkout, subscription creation, domain purchase, and webhook ingestion.
- **OpenAPI Generation:** Exported automatically to `docs/openapi/v1.json` in CI and consumed by `@shopnix/api-client` so all 4 external Git repositories never drift from backend contracts.

---

## 2. Public & Onboarding APIs (`/api/v1/public/*` & `/api/v1/auth/*`)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/public/plans` | List active dynamic subscription plans, prices, features & add-ons |
| `GET` | `/public/templates` | Browse & filter Free, Paid, and Plan-Exclusive templates |
| `GET` | `/public/templates/:slug` | Template preview metadata, schema capabilities & live demo URL |
| `GET` | `/public/domains/availability?domain=...` | Real-time subdomain & purchasable custom domain availability check |
| `POST` | `/auth/register` | Create user account + send verification email |
| `POST` | `/auth/login` | Authenticate + issue HttpOnly SameSite JWT + rotated refresh token |
| `POST` | `/auth/refresh` | Rotate refresh token (revokes old token family on replay detection) |
| `POST` | `/auth/logout` | Revoke active device session |
| `POST` | `/auth/verify-email` | Verify account email |
| `POST` | `/auth/password/forgot` & `/reset` | Secure time-limited password reset |
| `POST` | `/auth/mfa/setup` & `/verify` | TOTP MFA enrollment & challenge |
| `POST` | `/auth/sso/handoff` | Issue single-use 60s SSO code to switch between Ecommerce Admin ↔ Blog Admin |
| `POST` | `/auth/sso/exchange` | Exchange single-use SSO code for scoped target dashboard session |
| `POST` | `/onboarding/subscribe` | Initiate subscription checkout + enqueue 23-step BullMQ tenant provisioning |
| `GET` | `/onboarding/provisioning/:job_id` | Poll live 23-step tenant provisioning progress |

---

## 3. Main SaaS Control Plane APIs (`/api/v1/platform/*` — Platform Owner & Staff RBAC)

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/platform/analytics/overview` | MRR, ARR, churn, total/active/trial/suspended tenants, website type & template distribution |
| `GET` | `/platform/tenants` | Paginated tenant directory with search, status, plan, website_type & cluster filters |
| `GET` | `/platform/tenants/:id` | Full tenant dossier (DB health, schema version, domains, entitlements, usage, billing) |
| `PATCH` | `/platform/tenants/:id/status` | Suspend, reactivate, grant grace period, or archive tenant |
| `POST` | `/platform/tenants/:id/switch-session` | **Workspace Switcher:** Issue audited single-use SSO code (`target_app: 'ecommerce_admin' \| 'blog_admin'`) |
| `POST` | `/platform/tenants/:id/entitlement-overrides` | Set per-tenant admin feature/quota overrides |
| `POST` | `/platform/tenants/:id/export` | Trigger GDPR/offboarding full tenant data export job |
| `GET` | `/platform/provisioning-jobs` | List active, completed, and failed provisioning jobs |
| `POST` | `/platform/provisioning-jobs/:id/retry` | Retry failed provisioning job from last failed step |
| `POST` | `/platform/plans` & `PATCH /platform/plans/:id` | Create/edit/archive dynamic subscription plans & limits |
| `POST` | `/platform/add-ons` & `PATCH /platform/add-ons/:id` | Manage modular Ecommerce/Blog/SEO/Storage/Domain add-ons |
| `POST` | `/platform/templates` & `POST /platform/templates/:id/versions` | Publish/update marketplace templates & config JSON schemas |
| `GET` | `/platform/billing/invoices` & `/payments` | Platform-wide billing ledger, failed payments & refund actions |
| `GET` | `/platform/domains` | All platform subdomains, purchased domains & BYOD verification status |
| `GET` | `/platform/infrastructure/health` | MongoDB clusters, TenantConnectionManager LRU stats, Redis & BullMQ queue metrics |
| `GET` | `/platform/audit-logs` | Immutable platform admin & staff impersonation audit trail |

---

## 4. Merchant Ecommerce Admin APIs (`/api/v1/merchant/ecommerce/*` — Requires `entitlements.ecommerce = true`)
Consumed by **Separate Git Repo 1 (`merchant-ecommerce-admin`)**:
- **Products & Catalog:** `GET/POST /products`, `GET/PATCH/DELETE /products/:id`, `GET/POST/PATCH/DELETE /categories`, `GET/POST/PATCH/DELETE /products/:id/variants`
- **Inventory:** `GET /inventory`, `POST /inventory/adjust`, `GET /inventory/movements`
- **Orders:** `GET/POST /orders`, `GET /orders/:id`, `PATCH /orders/:id/status`, `POST /orders/:id/notes`
- **Customers & Coupons:** `GET/POST/PATCH /customers`, `GET/POST/PATCH/DELETE /coupons`
- **Ecommerce Settings:** `GET/PATCH /settings/store`, `GET/PATCH /settings/shipping`, `GET/PATCH /settings/tax`, `GET/PATCH /settings/payments`
- **Analytics:** `GET /analytics/ecommerce`

---

## 5. Merchant Blog & Editorial Admin APIs (`/api/v1/merchant/blog/*` — Requires `entitlements.blog = true`)
Consumed by **Separate Git Repo 2 (`merchant-blog-admin`)**:
- **Posts:** `GET/POST /posts`, `GET/PATCH/DELETE /posts/:id`, `POST /posts/:id/publish`, `POST /posts/:id/schedule`
- **Taxonomy:** `GET/POST/PATCH/DELETE /categories`, `GET/POST/PATCH/DELETE /tags`
- **Pages & Authors:** `GET/POST/PATCH/DELETE /pages`, `GET /authors`
- **Blog Analytics:** `GET /analytics/blog`

---

## 6. Shared Merchant Workspace APIs (`/api/v1/merchant/*` — Both Repo 1 & Repo 2)
- **Entitlements & Usage:** `GET /entitlements`, `GET /usage`, `GET /subscription`, `POST /subscription/upgrade`, `POST /subscription/add-ons`
- **Templates & Theme:** `GET /templates`, `POST /templates/:id/install`, `GET/PATCH /theme`, `GET/PATCH /navigation`
- **Domains & Registrar:** `GET /domains`, `GET /domains/search?q=...`, `POST /domains/purchase`, `POST /domains/connect-byod`, `POST /domains/:id/verify`, `PATCH /domains/:id/primary`, `DELETE /domains/:id`
- **Media (AWS S3 / R2 / Cloudinary):** `POST /media/upload-intent` (checks atomic storage quota & returns pre-signed S3 PUT URL or Cloudinary signed upload params), `POST /media/confirm`, `GET /media`, `DELETE /media/:id`
- **Team & Notifications:** `GET/POST/PATCH/DELETE /team/members`, `GET/POST /team/roles`, `GET /notifications`, `PATCH /notifications/:id/read`

---

## 7. Storefront & Blog Delivery APIs (`/api/v1/storefront/*` — Hostname-Resolved, Public/Customer Auth)
Consumed by **Separate Git Repo 3 (`tenant-ecommerce-storefront`)** and **Separate Git Repo 4 (`tenant-blog-frontend`)**:
- `GET /storefront/bootstrap` — Resolves tenant by `Host`, returns `website_type`, `theme`, `template_renderer_key`, `navigation`, `seo_defaults`, `feature_flags`, and `canonical_origin`.
- **Ecommerce Delivery:** `GET /storefront/products`, `GET /storefront/products/:slug`, `GET /storefront/categories`, `POST /storefront/cart/validate`, `POST /storefront/checkout` (requires `Idempotency-Key`), `GET /storefront/customer/orders`.
- **Blog Delivery:** `GET /storefront/blog/posts`, `GET /storefront/blog/posts/:slug`, `GET /storefront/blog/categories`, `GET /storefront/blog/tags`, `GET /storefront/blog/rss-data`.
- **Pages & SEO:** `GET /storefront/pages/:slug`, `GET /storefront/seo/sitemap-data`, `GET /storefront/seo/robots`.

---

## 8. Signed Webhooks (`/api/v1/webhooks/*`)
- `POST /webhooks/billing/:provider` (Stripe / SSLCommerz / bKash — HMAC signature verified + `webhook_events` idempotency)
- `POST /webhooks/domains/:provider` (Registrar & SSL issuance status callbacks)

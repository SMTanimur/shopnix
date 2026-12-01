# Shopnix — Database Architecture & Strict `snake_case` MongoDB Specification

## 1. Non-Negotiable Database Rules

1. **Strict `snake_case` Everywhere:** Every database name, collection name, field name, embedded sub-document key, index key, and enum value MUST be lowercase `snake_case` (e.g., `tenant_id`, `database_name`, `max_storage_bytes`, `is_primary`, `published_at`, `created_at`, `updated_at`, `deleted_at`).
2. **Physical Database Isolation:**
   - **Platform Control Plane DB:** `platform_main` (18 collections).
   - **Dedicated Tenant DBs:** `tenant_{short_tenant_id}_{slug}` (16 domain collections + `schema_migrations`), routed across one or more MongoDB clusters via `cluster_id`.
3. **Soft Deletion:** Business entity collections include `deleted_at: Date | null`. Standard queries always filter `{ deleted_at: null }`.
4. **Index Discipline:** Every index must back an actual query pattern or uniqueness constraint. No unindexed collection scans on high-cardinality fields.

---

## 2. Platform Database (`platform_main` — 18 Collections)

### 2.1 `tenants`
Core tenant identity, website mode, and lifecycle state.
```typescript
{
  _id: ObjectId,
  tenant_uid: string,                   // Public immutable ULID/UUID e.g. 'tnt_01hx...'
  name: string,
  slug: string,                         // Unique lowercase URL-safe slug
  owner_user_id: ObjectId,              // Ref: users
  website_type: 'ecommerce_only' | 'blog_only' | 'ecommerce_and_blog' | 'business_with_ecommerce' | 'business_with_blog',
  status: 'pending' | 'provisioning' | 'active' | 'grace_period' | 'suspended' | 'cancelled' | 'failed' | 'archived',
  active_subscription_id: ObjectId | null,
  active_template_id: ObjectId | null,
  active_template_version: string | null,
  primary_domain: string,               // Default: '{slug}.shopnix.app' or verified custom domain
  grace_period_ends_at: Date | null,
  suspended_reason: string | null,
  retention_expires_at: Date | null,    // Explicit deletion window after cancellation
  created_at: Date,
  updated_at: Date,
  deleted_at: Date | null
}
```
**Indexes:** `{ tenant_uid: 1 }` (unique), `{ slug: 1 }` (unique), `{ owner_user_id: 1 }`, `{ status: 1, created_at: -1 }`.

### 2.2 `tenant_databases`
Multi-cluster shard & dedicated DB registry (never exposed to clients).
```typescript
{
  _id: ObjectId,
  tenant_id: ObjectId,                  // Ref: tenants (unique)
  cluster_id: string,                   // e.g. 'cluster_ap_south_01'
  database_name: string,                // e.g. 'tenant_01hx9a_acme' (unique)
  schema_version: number,               // Latest applied tenant migration version
  status: 'creating' | 'ready' | 'migrating' | 'degraded' | 'archived' | 'dropped',
  storage_size_bytes: number,
  last_health_check_at: Date | null,
  last_backup_at: Date | null,
  backup_status: 'healthy' | 'pending' | 'failed',
  created_at: Date,
  updated_at: Date
}
```
**Indexes:** `{ tenant_id: 1 }` (unique), `{ database_name: 1 }` (unique), `{ cluster_id: 1, status: 1 }`.

### 2.3 `tenant_domains`
Supports Default Platform Subdomains, In-Platform Purchased Domains, and BYOD Custom Domains.
```typescript
{
  _id: ObjectId,
  tenant_id: ObjectId,
  hostname: string,                     // Normalized lowercase e.g. 'acme.shopnix.app', 'brand.com', 'blog.brand.com'
  domain_type: 'platform_subdomain' | 'purchased_domain' | 'custom_byod',
  routing_target: 'combined_edge' | 'ecommerce_storefront' | 'blog_frontend',
  blog_routing_mode: 'subpath' | 'subdomain', // 'brand.com/blog' vs 'blog.brand.com'
  is_primary: boolean,
  verification_status: 'pending' | 'verified' | 'failed',
  verification_txt_token: string,       // e.g. 'shopnix-verify=...'
  ssl_status: 'pending' | 'issuing' | 'active' | 'expired' | 'failed',
  registrar_provider: 'namecheap' | 'cloudflare' | 'godaddy' | 'sandbox' | null,
  registrar_order_id: string | null,
  registered_at: Date | null,
  expires_at: Date | null,
  auto_renew: boolean,
  verified_at: Date | null,
  created_at: Date,
  updated_at: Date,
  deleted_at: Date | null
}
```
**Indexes:** `{ hostname: 1 }` (unique, partialFilterExpression: `{ deleted_at: null }`), `{ tenant_id: 1, is_primary: 1 }`, `{ verification_status: 1, ssl_status: 1 }`.

### 2.4 `users`
Merchant owners, tenant staff, and platform accounts.
```typescript
{
  _id: ObjectId,
  first_name: string,
  last_name: string,
  email: string,                        // Lowercase unique
  password_hash: string,
  phone_number: string | null,
  email_verified_at: Date | null,
  mfa_enabled: boolean,
  mfa_secret_encrypted: string | null,
  status: 'active' | 'suspended' | 'locked',
  tenant_memberships: [
    {
      tenant_id: ObjectId,
      role: 'owner' | 'admin' | 'editor' | 'staff' | 'custom',
      custom_role_id: ObjectId | null,
      permissions: string[],
      joined_at: Date
    }
  ],
  last_login_at: Date | null,
  created_at: Date,
  updated_at: Date,
  deleted_at: Date | null
}
```
**Indexes:** `{ email: 1 }` (unique), `{ 'tenant_memberships.tenant_id': 1 }`.

### 2.5 `platform_admins`
Central SaaS Control Plane Owners & Staff with RBAC + Workspace Switch permissions.
```typescript
{
  _id: ObjectId,
  user_id: ObjectId,                    // Ref: users (unique)
  role: 'platform_owner' | 'platform_super_admin' | 'platform_support_staff' | 'platform_finance_staff' | 'platform_template_curator',
  permissions: string[],                // e.g. ['tenants:read', 'tenants:impersonate', 'plans:write', 'billing:refund']
  can_switch_tenant_workspace: boolean,
  is_active: boolean,
  created_at: Date,
  updated_at: Date
}
```
**Indexes:** `{ user_id: 1 }` (unique), `{ role: 1, is_active: 1 }`.

### 2.6 `plans`
Dynamic, admin-configurable subscription plans (zero hardcoded plans in code).
```typescript
{
  _id: ObjectId,
  code: string,                         // Unique e.g. 'free', 'starter', 'basic', 'pro', 'business', 'enterprise'
  name: string,
  description: string,
  currency: string,                     // e.g. 'USD', 'BDT'
  monthly_price: number,
  annual_price: number,
  trial_days: number,
  commission_rate_bps: number,          // Default: 0 (0% sales commission)
  status: 'draft' | 'active' | 'archived',
  supported_website_types: string[],
  entitlements: {
    ecommerce: boolean,
    blog: boolean,
    custom_domain: boolean,
    domain_purchase_enabled: boolean,
    free_templates: boolean,
    paid_templates: boolean,
    advanced_analytics: boolean,
    advanced_seo: boolean,
    api_access: boolean,
    max_products: number,               // -1 = unlimited
    max_blog_posts: number,             // -1 = unlimited
    max_team_members: number,
    max_domains: number,
    max_storage_bytes: number,
    max_monthly_orders: number
  },
  sort_order: number,
  created_at: Date,
  updated_at: Date
}
```
**Indexes:** `{ code: 1 }` (unique), `{ status: 1, sort_order: 1 }`.

### 2.7 `add_ons`
Modular feature bundles & quota boosters (`ecommerce_bundle`, `blog_bundle`, `advanced_seo`, `extra_storage_10gb`, `extra_domain`, `extra_team_seats`, `premium_templates_pass`).
```typescript
{
  _id: ObjectId,
  code: string,                         // Unique
  name: string,
  description: string,
  category: 'module' | 'quota' | 'feature',
  currency: string,
  monthly_price: number,
  annual_price: number,
  entitlement_delta: Record<string, boolean | number>,
  is_active: boolean,
  created_at: Date,
  updated_at: Date
}
```

### 2.8 `subscriptions`
```typescript
{
  _id: ObjectId,
  tenant_id: ObjectId,
  plan_id: ObjectId,
  plan_code: string,
  billing_interval: 'monthly' | 'annual',
  status: 'trialing' | 'active' | 'past_due' | 'grace_period' | 'cancelled' | 'expired',
  active_add_on_codes: string[],
  provider: 'stripe' | 'sslcommerz' | 'bkash' | 'manual' | 'sandbox',
  provider_customer_id: string | null,
  provider_subscription_id: string | null,
  current_period_start: Date,
  current_period_end: Date,
  trial_ends_at: Date | null,
  cancel_at_period_end: boolean,
  cancelled_at: Date | null,
  created_at: Date,
  updated_at: Date
}
```
**Indexes:** `{ tenant_id: 1, status: 1 }`, `{ provider_subscription_id: 1 }` (sparse).

### 2.9 `entitlements`
Authoritative materialized entitlements per tenant (`AdminOverride > ActiveAddOns > TrialGrant > PlanBase`).
```typescript
{
  _id: ObjectId,
  tenant_id: ObjectId,                  // Unique
  plan_code: string,
  effective_features: Record<string, boolean | number>,
  admin_overrides: Record<string, boolean | number>,
  add_on_grants: Record<string, boolean | number>,
  recomputed_at: Date,
  created_at: Date,
  updated_at: Date
}
```
**Indexes:** `{ tenant_id: 1 }` (unique).

### 2.10 `templates` & 2.11 `template_versions`
Versioned Template Marketplace catalog (never stores raw tenant JS).
```typescript
// templates
{
  _id: ObjectId,
  template_uid: string,
  name: string,
  slug: string,                         // Unique
  description: string,
  category: string,                     // 'fashion', 'electronics', 'magazine', 'minimal_blog', 'hybrid_brand'
  tags: string[],
  template_type: 'ecommerce' | 'blog' | 'combined' | 'business' | 'landing',
  supported_website_types: string[],
  pricing_tier: 'free' | 'paid' | 'subscription_exclusive',
  price_amount: number,
  currency: string,
  license_type: 'standard' | 'extended',
  renderer_key: string,                 // Trusted key in Repo 3 / Repo 4 template registry
  latest_version: string,               // SemVer e.g. '1.2.0'
  preview_images: string[],
  preview_video_url: string | null,
  required_entitlements: string[],
  performance_score: number | null,
  author_name: string,
  status: 'draft' | 'published' | 'deprecated',
  created_at: Date,
  updated_at: Date
}

// template_versions
{
  _id: ObjectId,
  template_id: ObjectId,
  version: string,
  changelog: string,
  config_json_schema: Record<string, unknown>, // JSON Schema validating tenant theme config
  default_theme_config: Record<string, unknown>,
  supported_sections: string[],
  min_engine_version: string,
  created_at: Date
}
```
**Indexes:** `templates`: `{ slug: 1 }` (unique), `{ template_type: 1, pricing_tier: 1, status: 1 }`; `template_versions`: `{ template_id: 1, version: 1 }` (unique).

### 2.12 `payments`, 2.13 `invoices`, 2.14 `provisioning_jobs`, 2.15 `usage_records`, 2.16 `audit_logs`, 2.17 `webhook_events`, 2.18 `platform_settings`
- **`payments`:** `{ _id, tenant_id, subscription_id, invoice_id, provider, provider_payment_id, amount, currency, status, payment_type: 'subscription' | 'template_purchase' | 'domain_registration' | 'add_on', metadata, created_at, updated_at }`.
- **`invoices`:** `{ _id, tenant_id, invoice_number (unique), subscription_id, line_items, subtotal, tax_amount, total_amount, currency, status, due_at, paid_at, pdf_url, created_at, updated_at }`.
- **`provisioning_jobs`:** `{ _id, tenant_id, idempotency_key (unique), status: 'queued' | 'running' | 'completed' | 'failed' | 'rolled_back', current_step, total_steps: 23, steps: [{ step_number, name, status, started_at, completed_at, error_message }], retry_count, created_at, updated_at }`.
- **`usage_records`:** `{ _id, tenant_id, billing_period: 'YYYY-MM', product_count, blog_post_count, team_member_count, domain_count, storage_bytes, monthly_order_count, api_requests_count, updated_at }` (Unique index: `{ tenant_id: 1, billing_period: 1 }`).
- **`audit_logs`:** `{ _id, actor_id, actor_type, tenant_id, action, resource_type, resource_id, ip_address, user_agent, before_state, after_state, created_at }` (TTL/archive index on `created_at`).
- **`webhook_events`:** `{ _id, provider, external_event_id, event_type, signature_valid, processing_status: 'received' | 'processed' | 'failed', payload_hash, processed_at, created_at }` (Unique index: `{ provider: 1, external_event_id: 1 }` for strict idempotency).
- **`platform_settings`:** `{ _id, key (unique), default_media_provider: 'aws_s3' | 'cloudinary' | 'cloudflare_r2', default_subdomain_root: 'shopnix.app', feature_flags, maintenance_mode, updated_by, updated_at }`.

---

## 3. Dedicated Tenant Database (`tenant_{id}_{slug}` — 16 Collections + `schema_migrations`)

All collections below live inside each tenant's dedicated MongoDB database in strict `snake_case`:

| # | Collection Name | Core `snake_case` Fields & Key Indexes |
|---|---|---|
| 1 | `products` | `name, slug (unique), sku (unique), description, short_description, status, regular_price, sale_price, cost_price, category_ids, tags, images, has_variants, seo_title, seo_description, created_at, updated_at, deleted_at` + `$text` index on `name, description` |
| 2 | `product_categories` | `name, slug (unique), parent_id, description, image_url, sort_order, is_active, seo_title, seo_description` |
| 3 | `product_variants` | `product_id, sku (unique), title, option_values, regular_price, sale_price, weight_grams, image_url, is_active` |
| 4 | `inventories` | `product_id, variant_id, warehouse_code, quantity_on_hand, quantity_reserved, low_stock_threshold, track_inventory, updated_at` (Unique: `{ product_id: 1, variant_id: 1, warehouse_code: 1 }`) |
| 5 | `orders` | `order_number (unique), idempotency_key (unique sparse), status, payment_status, payment_method, customer_id, customer_name, customer_email, customer_phone, shipping_address, items, subtotal, discount_amount, tax_amount, shipping_charge, total_amount, coupon_code, timeline, notes, created_at` |
| 6 | `customers` | `first_name, last_name, email (unique sparse), phone_number, addresses, total_orders, total_spent, tags, is_high_risk, created_at, deleted_at` |
| 7 | `coupons` | `code (unique), discount_type: 'percentage' | 'fixed', discount_value, min_order_amount, max_uses, used_count, starts_at, expires_at, is_active` |
| 8 | `blog_posts` | `title, slug (unique), excerpt, content_blocks, content_html_sanitized, status: 'draft' | 'scheduled' | 'published' | 'archived', author_id, category_ids, tag_ids, featured_image_url, reading_time_minutes, published_at, scheduled_for, seo_title, seo_description, og_image_url, canonical_url, view_count, created_at, deleted_at` + `$text` index on `title, excerpt` |
| 9 | `blog_categories` | `name, slug (unique), parent_id, description, seo_title, seo_description, sort_order` |
| 10 | `blog_tags` | `name, slug (unique), post_count` |
| 11 | `pages` | `title, slug (unique), page_type: 'static' | 'landing' | 'legal' | 'contact', content_blocks, status, seo_title, seo_description, noindex, published_at` |
| 12 | `media_assets` | `storage_provider: 'aws_s3' | 'cloudinary' | 'cloudflare_r2', storage_key (unique), public_url, file_name, mime_type, size_bytes, width, height, alt_text, folder, uploaded_by, created_at, deleted_at` |
| 13 | `themes` | `template_id, template_slug, template_version, is_active, config_version, colors, typography, logo_url, favicon_url, header_config, footer_config, homepage_sections, product_page_config, blog_page_config, custom_sections, updated_at` |
| 14 | `navigations` | `location: 'header' | 'footer' | 'mobile' | 'blog_sidebar' (unique), items: [{ label, url, target, children, sort_order }], updated_at` |
| 15 | `store_settings` | `key (unique), store_name, tagline, support_email, support_phone, currency, timezone, shipping_zones, tax_rules, checkout_config, payment_gateways_encrypted, media_provider_override, social_links, seo_defaults, robots_txt_custom, redirects` |
| 16 | `analytics_events` | `event_type: 'page_view' | 'product_view' | 'add_to_cart' | 'checkout_start' | 'order_completed' | 'article_read', entity_id, path, referrer, session_hash, device_type, created_at` (TTL index optional / rolled up daily) |
| — | `schema_migrations` | `version (unique), name, checksum, applied_at, duration_ms` |

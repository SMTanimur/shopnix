# Shopnix — Dynamic Subscriptions, Entitlements Engine & Billing Architecture

## 1. Dynamic Subscription Plans (Zero Hardcoded Frontend Logic)

All plans (`free`, `starter`, `basic`, `pro`, `business`, `enterprise`, `custom`) are stored in `platform_main.plans` and managed dynamically from the **Main SaaS Control Plane (`/admin/plans`)**.
- Supports **Monthly** and **Annual** billing intervals, configurable **Trial Durations** (e.g., 14-day no-card trial), and **0% Sales Commission** (`commission_rate_bps: 0`) by default—matching Brikvent.com's merchant-friendly positioning while adding modular **Ecommerce + Blog** flexibility.

### Reference Plan Matrix (Admin-Configurable)

| Entitlement Key | Free | Starter | Basic | Pro | Business | Enterprise |
|---|---|---|---|---|---|---|
| `ecommerce` | Optional | Yes | Yes | Yes | Yes | Yes |
| `blog` | Yes | Yes | Yes | Yes | Yes | Yes |
| `free_templates` | Yes | Yes | Yes | Yes | Yes | Yes |
| `paid_templates` | No | Add-on | Add-on | Yes | Yes | Yes |
| `custom_domain` | No | Yes | Yes | Yes | Yes | Yes |
| `domain_purchase_enabled` | No | Yes | Yes | Yes | Yes | Yes |
| `max_products` | 25 | 250 | 1,000 | 5,000 | Unlimited (-1) | Unlimited (-1) |
| `max_blog_posts` | 20 | 100 | 500 | 2,000 | Unlimited (-1) | Unlimited (-1) |
| `max_team_members` | 1 | 3 | 5 | 15 | 50 | Unlimited (-1) |
| `max_domains` | 1 (sub) | 2 | 3 | 5 | 15 | Custom |
| `max_storage_bytes` | 500 MB | 2 GB | 10 GB | 50 GB | 250 GB | Custom |
| `advanced_analytics` | No | No | Basic | Yes | Yes | Yes |
| `advanced_seo` | Basic | Yes | Yes | Yes | Yes | Yes |
| `api_access` | No | No | Optional | Yes | Yes | Yes |

### Modular Bundles, Granular Feature Catalog & Prepaid Credits Wallet
Platform Owners can customize any subscription plan dynamically via `GET /api/v1/platform/feature-catalog` (`34` granular module switches + `9` numeric quotas across 10 domains: Overview/POS/Inbox, Sales/Returns/Couriers/Incomplete Orders, Inventory/Barcode/Stock Transfer, Purchases, Online Store/Themes/Flash Sales/Reviews, Editorial Blog CMS, CRM/Campaigns/Meta Ads/Visitor Analytics, AI Assistant/Automations/IVR/Fraud Checker, Finance & Accounting, and Setup/Domains/HR & Payroll).
- **Prepaid Credits Wallet (`tenant_credit_wallets` + `credit_ledger`):** Metered high-cost features (`ai_assistant`, `ivr_call`, `sms_campaign`, `fraud_check`, `email_campaign`) deduct credits atomically with idempotency keys and return `402 INSUFFICIENT_CREDITS` if the balance is exhausted.
- **Modular Add-Ons (`platform_main.add_ons`):**
  - `ecommerce_module_addon`, `blog_module_addon`, `pos_and_inventory_addon`, `accounting_and_hr_addon`, `visitor_analytics_addon`, `ai_and_automations_addon`, `extra_storage_10gb`, `extra_custom_domain`, `extra_team_seats_5`, `premium_templates_pass`.

---

## 2. Authoritative Entitlements Engine (`EntitlementsService`)

**Strict Rule:** Neither backend nor frontend may write `if (plan === 'pro')`. Every capability check queries the centralized Entitlements Engine.

### Precedence & Merge Algorithm
```text
Effective Entitlements = Merge(
  1. Base Plan Entitlements (plans.entitlements)
  2. Active Trial Grants (if subscription.status === 'trialing')
  3. Active Add-On Deltas (boolean OR; numeric SUM unless -1 unlimited)
  4. Platform Admin Overrides (highest precedence, audited)
)
```

### Enforcement Layers
1. **NestJS `@RequireEntitlement('ecommerce')` / `@RequireQuota('max_products')` Guard:** Enforced on every `/api/v1/merchant/*` route before controller logic executes.
2. **Atomic Quota Checks:** Creating a product, publishing a blog post, adding a team member, connecting a domain, or requesting a media upload pre-signed URL checks `usage_records` against `effective_features`.
3. **Redis Caching & Instant Refresh:** Cached at `tenant:{tenant_id}:entitlements` (TTL 300s) and immediately invalidated on upgrade, downgrade, add-on purchase, expiration, or admin override.
4. **Frontend Feature-Awareness:** Repo 1 (`merchant-ecommerce-admin`) and Repo 2 (`merchant-blog-admin`) fetch `GET /api/v1/merchant/entitlements` to show/hide modules and display real-time quota progress bars—while the API always enforces the ultimate truth.

---

## 3. Provider-Agnostic Billing Adapter Architecture

Business logic lives strictly in `BillingService` and `SubscriptionsService`; payment gateways implement `IBillingProviderAdapter`:
- `StripeBillingAdapter` (Global cards, Apple/Google Pay, automated proration)
- `SslCommerzBillingAdapter` / `BkashBillingAdapter` (Bangladesh / BDT regional recurring & invoice payments)
- `SandboxBillingAdapter` (Deterministic local development & E2E test checkout)

### Billing & Webhook Safety Invariants
1. **Internal State Authority:** Payment providers notify via webhooks, but `platform_main.subscriptions` + `entitlements` remain the reconciled source of truth.
2. **Webhook Security:** Every webhook verifies HMAC signatures, rejects stale timestamps (>5 min replay window), and inserts `{ provider, external_event_id }` into `webhook_events` (unique index) so duplicate deliveries are safely ignored.

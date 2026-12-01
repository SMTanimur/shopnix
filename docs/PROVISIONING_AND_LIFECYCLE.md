# Shopnix — 23-Step Automated Tenant Provisioning & Lifecycle Specification

## 1. Asynchronous Idempotent Provisioning Architecture

Database creation, index migrations, default data seeding, template initialization, and subdomain registration **never** run synchronously inside an HTTP checkout request. Upon checkout confirmation, the backend enqueues a BullMQ job on `tenant-provisioning` guarded by a distributed Redis lock (`lock:provisioning:{tenant_id}`) and a unique `idempotency_key` in `platform_main.provisioning_jobs`.

### The 23-Step Provisioning Pipeline

| Step | Step Key | Action | Idempotency & Rollback Behavior |
|---|---|---|---|
| 1 | `create_tenant_record` | Insert `tenants` record (`status: 'provisioning'`) | Upsert by `idempotency_key` |
| 2 | `generate_tenant_uid` | Generate immutable ULID (`tnt_01hx...`) | Preserved on retry |
| 3 | `generate_tenant_slug` | Reserve unique URL-safe slug | Preserved on retry |
| 4 | `bind_tenant_owner` | Associate authenticated owner user & `owner` membership | Idempotent `$addToSet` |
| 5 | `allocate_tenant_database` | Select least-loaded `cluster_id`, register `tenant_databases` (`tenant_{id}_{slug}`) | Upsert by `tenant_id` |
| 6 | `run_tenant_migrations` | Execute `MigrationRunner` to create all 16 collections & indexes | Tracked in `schema_migrations` |
| 7 | `seed_initial_data` | Seed default warehouse, currency, and starter sample structures | Checks existing records first |
| 8 | `create_store_settings` | Create `store_settings` document (for ecommerce modes) | Upsert by `key: 'default'` |
| 9 | `create_blog_settings` | Create default blog categories & editorial settings (if blog enabled) | Upsert by `slug: 'general'` |
| 10 | `initialize_website_type` | Persist `website_type` & module flags (`ecommerce_only`, `blog_only`, `ecommerce_and_blog`, etc.) | Idempotent update |
| 11 | `initialize_entitlements` | Materialize `entitlements` document from Plan + Add-ons + Trial | Upsert by `tenant_id` |
| 12 | `initialize_usage_limits` | Create initial `usage_records` document for current `YYYY-MM` | Upsert by `{ tenant_id, billing_period }` |
| 13 | `assign_selected_template` | Verify entitlement/payment & bind `active_template_id` + version | Idempotent update |
| 14 | `initialize_theme_config` | Create tenant `themes` record from template's `default_theme_config` | Upsert active theme |
| 15 | `generate_default_subdomain` | Provision default `https://{slug}.shopnix.app` in `tenant_domains` (`verified`, `ssl: active`) | Upsert by `hostname` |
| 16 | `configure_domain_registry` | Populate Redis `platform:domain:{slug}.shopnix.app` routing entry | Atomic Redis `SETEX` |
| 17 | `create_tenant_admin_access` | Initialize default RBAC role presets (`owner`, `admin`, `editor`, `staff`) | Idempotent upsert |
| 18 | `create_initial_website_config` | Seed default `navigations` (`header`, `footer`) & `pages` (`about`, `contact`, `privacy`) | Upsert by `slug`/`location` |
| 19 | `verify_db_connectivity` | Execute `pingTenantDb(cluster_id, database_name)` health probe | Fails step if unreachable |
| 20 | `verify_tenant_configuration` | Assert theme, domain, entitlements, and owner membership are valid | Fails step if incomplete |
| 21 | `activate_tenant` | Transition `tenants.status` → `'active'` & `tenant_databases.status` → `'ready'` | Atomic status update |
| 22 | `notify_customer` | Enqueue welcome email + in-app notification with dashboard & live URLs | Deduplicated by job ID |
| 23 | `record_provisioning_audit` | Mark `provisioning_jobs.status = 'completed'` & write `audit_logs` | Final terminal marker |

### Failure Handling & Recovery
- Every step's `status`, `started_at`, `completed_at`, and `error_message` is persisted in `provisioning_jobs.steps`.
- Transient infrastructure failures automatically retry with exponential backoff (up to 5 attempts) resuming from the **first incomplete step**.
- Permanent failures move to the BullMQ Dead-Letter Queue, alert Platform Admins in `/admin/jobs`, and allow **1-click Admin Retry** or **Safe Rollback** (dropping an unactivated empty DB and releasing the reserved slug).

---

## 2. Complete Tenant Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> pending: Checkout Created
    pending --> provisioning: Payment / Trial Confirmed
    provisioning --> active: 23-Step Saga Succeeded
    provisioning --> failed: Unrecoverable Provisioning Error
    failed --> provisioning: Admin Retry
    active --> grace_period: Subscription Payment Failed / Expired
    grace_period --> active: Billing Retry / Payment Recovered
    grace_period --> suspended: Grace Period Elapsed (e.g. 7 Days)
    active --> suspended: Admin Policy Suspension
    suspended --> active: Admin Reactivation / Payment Settled
    suspended --> cancelled: Merchant Cancellation / Retention Triggered
    cancelled --> archived: Data Export Complete & Retention Window Active
    archived --> [*]: Explicit Post-Retention Deprovisioning
```

### Data Retention & GDPR Export Policy
- Cancelling or expiring a subscription **never** deletes tenant data immediately.
- `grace_period` (default 7 days): Storefront remains online; admin shows payment banner and blocks new plan upgrades.
- `suspended`: Storefront shows clean branded suspension notice; Merchant Admin switches to read-only + billing recovery mode.
- `cancelled` / `archived`: Retains tenant database for configurable retention window (e.g., 90 days) and provides a **1-click Tenant Data Export Job** (Products, Orders, Customers, Blog Posts in JSON/CSV) before any explicit database drop is allowed.

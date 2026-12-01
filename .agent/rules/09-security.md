# 09 - Multi-Tenant Security, Entitlements & Isolation Rules

1. **Zero Client-Supplied `tenant_id` Trust:**
   - Never read `tenant_id` from `req.body`, `req.query`, or unverified client headers.
   - Always resolve tenant identity from verified `Host`/`X-Forwarded-Host` (backed by `platform_main.tenant_domains` with `verification_status: 'verified'`) or cryptographically signed JWT claims.
2. **Server-Side Entitlements Enforcement:**
   - Never hardcode `if (plan === 'pro')`. Always use `EntitlementsService` and `@RequireEntitlement()` / `@RequireQuota()` guards.
   - Enforcing feature gating in UI alone is strictly forbidden.
3. **Audited Platform Staff Workspace Switching:**
   - Platform Owners & Staff switching into a tenant's Ecommerce Admin or Blog Admin must use single-use, 60-second TTL `sso_exchange_code` tokens via `POST /api/v1/platform/tenants/:id/switch-session` and record an immutable `audit_logs` entry.
4. **Checkout, Media & Webhook Hardening:**
   - Public checkout requires `Idempotency-Key` + atomic stock reservation.
   - Media uploads must pass atomic `max_storage_bytes` quota verification and strict `tenants/{tenant_id}/` prefix checks.
   - All webhooks must verify HMAC-SHA256 signatures and deduplicate via unique `{ provider, external_event_id }` in `webhook_events`.
5. **Mandatory 9-Point Cross-Tenant Isolation Tests:**
   - Every PR touching tenant modules must pass automated cross-tenant isolation tests proving `Tenant A` cannot access `Tenant B` data, DB connections, domains, templates, or media.

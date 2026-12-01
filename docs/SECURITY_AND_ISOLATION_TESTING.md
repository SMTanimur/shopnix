# Shopnix — Security Invariants & Cross-Tenant Isolation Testing Specification

## 1. Defense-in-Depth Security Controls

| Threat Vector | Mandatory Defense |
|---|---|
| **Cross-Tenant Data Leakage** | Physical DB-per-tenant (`tenant_{id}_{slug}`) + `AsyncLocalStorage` `TenantContextService` + zero client-supplied `tenant_id` trust |
| **IDOR (Insecure Direct Object Ref)** | Every repository resolves models strictly from the verified tenant DB + RBAC ownership checks |
| **Token Theft / Replay** | Short-lived JWT Access Tokens (15m) + HttpOnly `SameSite=Lax` Refresh Tokens with rotation & family revocation on reuse |
| **Privilege Escalation** | Server-side `RolesGuard` + `EntitlementGuard` on every endpoint; UI hiding is purely cosmetic |
| **Platform Staff Impersonation Abuse** | Single-use 60s SSO switch codes, explicit `can_switch_tenant_workspace` permission, mandatory `audit_logs` entry, visible banner |
| **XSS / Code Injection via Themes** | Declarative JSON-Schema validated themes; zero arbitrary JS execution; server-side HTML sanitization on blog posts & pages |
| **NoSQL Injection** | Strict Zod validation (`@shopnix/validators`) stripping `$` operators and unknown keys before Mongoose queries |
| **Webhook Forgery & Replay** | HMAC-SHA256 signature verification + timestamp tolerance window + unique `{ provider, external_event_id }` idempotency lock |
| **Checkout Double-Spend / Oversell** | Mandatory `Idempotency-Key` header + atomic Redis/MongoDB stock reservation (15-min TTL) |
| **Brute Force & Scraping** | Redis-backed sliding-window rate limiting per IP, per route, and per tenant |

---

## 2. Automated Testing Pyramid

1. **Unit Tests (`bun test`):**
   - `TenantContextService` (`AsyncLocalStorage` isolation across concurrent async promises).
   - `TenantConnectionManager` (LRU cache eviction, DB name regex guard, multi-cluster routing).
   - `EntitlementsService` (plan + add-on + trial + admin override precedence & quota bounds).
   - `TenantProvisioningService` (23-step idempotency & failure recovery).
   - `SsoWorkspaceSwitcherService` (single-use code consumption & expiration).
   - `MediaStorageService` (quota enforcement & tenant key prefix verification).
2. **Integration Tests:**
   - Real MongoDB (`platform_main` + multiple `tenant_*` DBs) and Redis/BullMQ containers.
   - Full Auth rotation, Billing webhook idempotency, Domain TXT verification, and ISR webhook signing.
3. **End-to-End Tests:**
   - Signup → Plan Selection → 23-Step Provisioning → Template Install → Subdomain Live → Custom Domain Connect → Product Creation → Blog Publishing → Plan Upgrade → Expiration Grace Period.

---

## 3. Mandatory 9-Point Cross-Tenant Isolation Security Test Suite

CI/CD **blocks every merge** unless all 9 automated security assertions pass between `Tenant A` and `Tenant B`:
1. `Tenant A` cannot read, update, or delete `Tenant B` **products** or **inventory**.
2. `Tenant A` cannot read or mutate `Tenant B` **orders**.
3. `Tenant A` cannot read or mutate `Tenant B` **customers**.
4. `Tenant A` cannot read, publish, or delete `Tenant B` **blog posts** or **pages**.
5. `Tenant A` cannot read or modify `Tenant B` **theme** or **store settings**.
6. `Tenant A` cannot trigger or reuse `Tenant B` **database connections** (verified via DB handle & concurrent `Promise.all` CLS isolation test).
7. `Tenant A` cannot claim, verify, or route `Tenant B` **custom domains** or **subdomains**.
8. `Tenant A` cannot access or forge `Tenant B` **template purchases** or **entitlements**.
9. `Tenant A` cannot access `Tenant B` **admin resources**, **media storage prefixes**, or **Platform Control Plane (`/api/v1/platform/*`)** endpoints.

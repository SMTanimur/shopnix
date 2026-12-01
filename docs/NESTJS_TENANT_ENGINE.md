# Shopnix — Super-Pro NestJS Multi-Tenant Engine Specification

## 1. Why Our NestJS Architecture Avoids `Scope.REQUEST`

In naïve NestJS multi-tenant implementations, developers inject `@Inject(REQUEST)` into a `TenantDatabaseService`. This triggers **Scope Bubbling**: NestJS converts every service, guard, repository, and controller depending on it to `Scope.REQUEST`, forcing the IoC container to re-instantiate the entire dependency tree on **every single HTTP request** and making the services unusable inside **BullMQ background workers** (which have no HTTP Request).

Shopnix uses the **Enterprise Singleton + `AsyncLocalStorage` (CLS) + Multi-Cluster Pooled `useDb`** pattern:
- **100% of Controllers, Services, and Repositories remain `Scope.DEFAULT` singletons.**
- Zero per-request dependency tree allocation.
- Works identically for HTTP requests, Webhooks, Cron jobs, and BullMQ Provisioning/Export workers via `tenantContext.run(context, async () => ...)`.

---

## 2. Core Components of the NestJS Tenant Engine

### 2.1 `TenantContextService` (`AsyncLocalStorage`)
Located in `apps/api/src/infrastructure/tenant-context/tenant-context.service.ts` (backed by Node.js native `AsyncLocalStorage`):

```typescript
export interface ResolvedTenantContext {
  tenant_id: string;
  tenant_slug: string;
  database_name: string;
  cluster_id: string;
  website_type:
    | 'ecommerce_only'
    | 'blog_only'
    | 'ecommerce_and_blog'
    | 'business_with_ecommerce'
    | 'business_with_blog';
  status: 'pending' | 'provisioning' | 'active' | 'grace_period' | 'suspended' | 'cancelled' | 'failed' | 'archived';
  actor_id?: string;
  actor_type: 'merchant_user' | 'platform_staff' | 'storefront_visitor' | 'system_worker';
  request_id: string;
}
```

- `run(ctx, callback)`: Enters an isolated async execution context.
- `getRequiredContext()`: Returns the active `ResolvedTenantContext` or throws `ForbiddenException('TENANT_CONTEXT_MISSING')`—guaranteeing a tenant repository can **never** execute a query without a verified tenant boundary.

---

### 2.2 `TenantResolutionGuard` (Zero Client-ID Trust)
Located in `apps/api/src/modules/tenant-resolution/tenant-resolution.guard.ts`.

**Absolute Security Rule:** Never trust `req.body.tenant_id`, `req.query.tenant_id`, or an unverified `X-Tenant-Id` header supplied by the client.

Resolution follows a strict trusted chain depending on the route plane:
1. **Storefront & Blog Delivery Plane (`/api/v1/storefront/*`):**
   - Extracts normalized `hostname` from verified `X-Forwarded-Host` (behind trusted Edge proxy) or `Host` header.
   - Looks up `platform:domain:{hostname}` in Redis → fallback to `platform_main.tenant_domains` (`verification_status: 'verified'`, `is_active: true`) joined with `platform_main.tenants`.
   - Rejects unverified domains with `404 TENANT_DOMAIN_NOT_FOUND` and suspended/cancelled tenants with `403 TENANT_SUSPENDED`.
2. **Merchant Admin Plane (`/api/v1/merchant/*`):**
   - Extracts cryptographically verified `tenant_id` from the signed JWT access token (`JwtAuthGuard`), cross-checked against `platform_main.tenants` (cached in Redis) and user membership in `tenant_members`.
   - For Platform Staff impersonation sessions, verifies the signed `impersonation_session_id` in Redis and ensures the session has not been revoked.
3. **Background Jobs (BullMQ Workers):**
   - Worker receives `tenant_id` from the trusted internal job payload, loads the authoritative `TenantDatabase` record from `platform_main`, and wraps execution inside `tenantContext.run(...)`.

---

### 2.3 Multi-Cluster Pooled `TenantConnectionManager` (`packages/database`)

Opening a new `mongoose.createConnection()` per tenant exhausts OS sockets and MongoDB connection limits once you cross ~100–200 tenants. Instead, `TenantConnectionManager`:

1. **Cluster Pool Registry:** Maintains **one pooled `mongoose.Connection` per MongoDB Cluster** (`cluster_id` → `MONGODB_CLUSTER_01_URI`, `MONGODB_CLUSTER_02_URI`, etc., configured with `maxPoolSize: 50`, `minPoolSize: 5`, `serverSelectionTimeoutMS: 5000`).
2. **Shared-Socket Logical DB Switching:** Calls `clusterConnection.useDb(database_name, { useCache: true })`. Mongoose shares the exact same underlying TCP socket pool while routing all wire-protocol commands strictly to `database_name` (`tenant_{id}_{slug}`).
3. **LRU Model & DB Handle Cache with Idle Eviction:**
   - Tracks `last_accessed_at` per tenant DB handle.
   - Configurable `MAX_CACHED_TENANT_DBS` (e.g., `500` active handles per API replica). When capacity is reached, evicts the least-recently-used idle tenant DB metadata from memory without closing the underlying cluster socket pool.
4. **Strict Database Name Validation:**
   - Regex whitelist `/^tenant_[a-z0-9]{8,24}_[a-z0-9_]{2,40}$/` prevents arbitrary DB routing or path traversal even if an internal bug occurs.
5. **Health Check & Circuit Breaker:**
   - Exposes `pingCluster(cluster_id)` and `pingTenantDb(cluster_id, database_name)` for `/api/v1/health` and the Platform Admin Database Health panel.

---

### 2.4 `BaseTenantRepository<T>` & Strict `snake_case` Enforcement

Every tenant domain module (`ProductsRepository`, `OrdersRepository`, `BlogPostsRepository`, `CustomersRepository`, etc.) extends `BaseTenantRepository<T>`:

```typescript
export abstract class BaseTenantRepository<T extends Document> {
  constructor(
    protected readonly modelName: string,
    protected readonly schema: Schema,
    protected readonly tenantContext: TenantContextService,
    protected readonly connectionManager: TenantConnectionManager,
  ) {}

  protected async getModel(): Promise<Model<T>> {
    const ctx = this.tenantContext.getRequiredContext();
    return this.connectionManager.getTenantModel<T>(
      ctx.cluster_id,
      ctx.database_name,
      this.modelName,
      this.schema,
    );
  }
}
```

Every schema automatically attaches `snakeCaseSchemaPlugin`:
- Enforces `timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }`.
- Adds `deleted_at: { type: Date, default: null, index: true }`.
- Configures `toJSON: { virtuals: true, versionKey: false }` so `id` (string) is always serialized alongside `_id`.
- Validates in development/test mode that no camelCase keys are accidentally registered on schemas.

---

### 2.5 Automated Per-Tenant Database `MigrationRunner`

Each tenant database contains a `schema_migrations` collection (`{ version, name, checksum, applied_at, duration_ms }`):
- During **Step 6 of Tenant Provisioning**, `MigrationRunner.runPendingMigrations(cluster_id, database_name)` creates all required collections, compound indexes, unique constraints, and text indexes, recording each migration idempotently.
- When a new platform release adds a tenant index or schema migration, a BullMQ rolling migration batch upgrades active tenant databases safely with version tracking in `platform_main.tenant_databases.schema_version`.

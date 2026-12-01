# 07 - Strict MongoDB `snake_case` & Dedicated DB-Per-Tenant Rules

1. **100% Strict Lowercase `snake_case`:**
   - Every MongoDB database name, collection name, field name, embedded sub-document key, enum value, and index definition MUST be lowercase `snake_case` (e.g., `tenant_id`, `database_name`, `cluster_id`, `max_storage_bytes`, `published_at`, `created_at`, `updated_at`, `deleted_at`).
   - CamelCase keys in MongoDB schemas are strictly forbidden.
2. **Dedicated Database Per Tenant:**
   - Platform control-plane data lives in `platform_main`.
   - Tenant business data (Ecommerce + Blog + Themes + Media metadata) lives in dedicated `tenant_{short_id}_{slug}` databases routed via `cluster_id`.
   - Never rely on single-database `tenant_id` filtering as the sole isolation mechanism.
3. **Connection Pooling & Safety:**
   - Never call `mongoose.createConnection()` per request or per tenant. Always use `TenantConnectionManager` (`clusterConn.useDb(database_name, { useCache: true })` with LRU cache eviction).
   - Validate `database_name` against `/^tenant_[a-z0-9]{8,24}_[a-z0-9_]{2,40}$/` before routing.
   - Never store binary files in MongoDB; store only `media_assets` metadata pointing to AWS S3, Cloudflare R2, or Cloudinary keys scoped to `tenants/{tenant_id}/...`.
4. **Schema Hygiene:**
   - Attach `snakeCaseSchemaPlugin` to all schemas (`created_at`, `updated_at`, `deleted_at`, virtual `id`).
   - Always validate `Types.ObjectId.isValid(id)` before casting to `ObjectId`.

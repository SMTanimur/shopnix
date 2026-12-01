# Shopnix — Pluggable Media Storage & CDN Architecture (AWS S3 / Cloudflare R2 / Cloudinary)

## 1. Zero-Binary-in-MongoDB & Direct-to-Storage Uploads

Tenant images (product galleries, variant photos, blog cover images, brand logos, favicons) are **never** stored in MongoDB or local container filesystems, and never proxy large binary streams through the NestJS API.

Instead, Shopnix implements a **Provider-Agnostic `IMediaStorageAdapter`** supporting:
1. **AWS S3 + CloudFront CDN (`AwsS3MediaAdapter`):** Issues short-lived (5-minute) pre-signed `PUT` URLs scoped strictly to `tenants/{tenant_id}/media/{yyyy}/{mm}/{uuid}.{ext}` with enforced `Content-Type` and `Content-Length` bounds.
2. **Cloudinary (`CloudinaryMediaAdapter`):** Issues HMAC-signed direct browser upload parameters scoped to folder `shopnix/tenants/{tenant_id}/media` with automatic WebP/AVIF format negotiation (`f_auto,q_auto`) and responsive transformation URLs.
3. **Cloudflare R2 (`CloudflareR2MediaAdapter`):** S3-compatible zero-egress storage using identical pre-signed upload flows + custom CDN domain.

Platform Owners configure the default provider in `platform_main.platform_settings.default_media_provider` (and Enterprise tenants can configure an isolated storage override in `store_settings`).

---

## 2. Atomic Quota-Guarded Upload Lifecycle

```mermaid
sequenceDiagram
    participant Admin as Repo 1 / Repo 2 (Merchant Admin)
    participant API as NestJS MediaService
    participant Ent as Entitlements & Usage Service
    participant Storage as AWS S3 / R2 / Cloudinary
    participant TenantDB as tenant_{id}_{slug}.media_assets

    Admin->>API: POST /api/v1/merchant/media/upload-intent { file_name, mime_type, size_bytes, folder }
    API->>API: Validate MIME allowlist (webp, jpeg, png, avif, svg-sanitized, pdf) & max file size
    API->>Ent: Check usage.storage_bytes + size_bytes <= entitlements.max_storage_bytes
    alt Quota Exceeded
        API-->>Admin: 403 STORAGE_QUOTA_EXCEEDED
    end
    API->>Storage: Generate Tenant-Scoped Pre-Signed PUT URL or Cloudinary Signature
    API-->>Admin: { upload_url, storage_key, provider, upload_headers, expires_in: 300 }
    Admin->>Storage: Direct Browser Upload (Binary File)
    Storage-->>Admin: 200 OK (ETag / public_id)
    Admin->>API: POST /api/v1/merchant/media/confirm { storage_key, width, height, alt_text }
    API->>TenantDB: Insert snake_case media_assets metadata
    API->>Ent: Atomically increment usage_records.storage_bytes (+size_bytes)
    API-->>Admin: 201 Created { id, public_url, storage_provider }
```

### Security & Cleanup Invariants
- **Strict Tenant Key Prefixing:** `deleteAsset(storage_key)` verifies `storage_key.startsWith(\`tenants/${tenant_id}/\`)` before calling the storage provider—making cross-tenant file deletion impossible.
- **Orphaned Upload Sweeper:** A daily BullMQ job reconciles unconfirmed uploads and decrements `usage_records.storage_bytes` when assets are permanently deleted.

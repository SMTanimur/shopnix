# Shopnix — DevOps, CI/CD, Observability & Deployment Runbook

## 1. Local Docker Development Stack
`docker-compose.yml` provisions the core infrastructure:
- **MongoDB 8.0:** Hosts `platform_main` and dynamically created `tenant_{id}_{slug}` databases.
- **Redis 7.0:** Hosts BullMQ job queues, tenant-scoped caches, rate limits, and SSO switch tokens.
- **NestJS API (`apps/api`):** Port `8000` (`/api/v1` + Swagger `/api/docs`).
- **Next.js Main SaaS Web (`apps/web`):** Port `5000` (Public Website + `/admin` Control Plane).

External Git repositories (Repos 1–4) can be cloned locally inside the git-ignored `external-apps/` directory and pointed to `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1` on ports `5001` (Ecommerce Admin), `5002` (Blog Admin), `5003` (Ecommerce Storefront), and `5004` (Blog Frontend).

---

## 2. CI/CD Pipeline (`.github/workflows/ci.yml`)
Every pull request and push to `main` executes:
1. `bun install --frozen-lockfile`
2. `bun run lint` (ESLint + workspace boundary + anti-slop checks)
3. `bun run typecheck` (Strict TypeScript across all `packages/*` and `apps/*`)
4. `bun test` (Unit + Cross-Tenant Isolation Security Suite)
5. `bun run build` (Full Turborepo production build)
6. **OpenAPI Contract Export:** Generates `docs/openapi/v1.json` and verifies `@shopnix/api-client` compatibility for the 4 external repositories.

---

## 3. Observability, Health Checks & Backups
- **Structured Logging (`@shopnix/logger`):** Pino JSON telemetry carrying `request_id`, `tenant_id`, `cluster_id`, `actor_id`, `status_code`, and `duration_ms` with automatic redaction of passwords, JWTs, API keys, and card details.
- **Health Endpoints (`/api/v1/health`):** Verifies `platform_main` connectivity, all registered MongoDB shard clusters, Redis ping, BullMQ queue depth, and `TenantConnectionManager` LRU cache metrics.
- **Backup & Restore Strategy:** Automated point-in-time MongoDB snapshots per cluster + per-tenant logical `mongodump --db=tenant_{id}_{slug}` before major migrations or retention archival.
- **Environment Variable Discipline:** All required keys documented in `.env.example` (`MONGODB_PLATFORM_URI`, `MONGODB_CLUSTER_01_URI`, `REDIS_URL`, `JWT_SECRET`, `REVALIDATION_SECRET`, `MEDIA_PROVIDER`, `AWS_S3_*`, `CLOUDINARY_*`, `DOMAIN_REGISTRAR_*`, `BILLING_PROVIDER`). Secrets are **never** committed.

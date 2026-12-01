# 01 - Architecture & 5-Repository Boundary Rules

1. **Five-Repository Separation:**
   - **Main Turborepo (`shopnix`):** Strictly contains the Public SaaS Marketing Website, Template Marketplace, Self-Serve Onboarding, Main SaaS Platform Control Plane (`/admin`), Central NestJS API (`apps/api`), and shared `packages/*`.
   - **4 Separate Independent Git Repositories (`external-apps/*`, ignored in `.gitignore` & `turbo.json`):**
     1. `merchant-ecommerce-admin`
     2. `merchant-blog-admin`
     3. `tenant-ecommerce-storefront`
     4. `tenant-blog-frontend`
2. **Strict Import Boundaries:**
   - `apps/web` never imports from `apps/api`. All calls use `@shopnix/api-client`.
   - `packages/*` never imports from `apps/*`.
   - Zero tenant frontend or merchant dashboard source code inside the Main SaaS repository.
3. **NestJS Multi-Tenant Engine (`AsyncLocalStorage` + Pooled `useDb`):**
   - **Never** use `Scope.REQUEST` for tenant DB injection. All controllers, services, and repositories remain `Scope.DEFAULT` singletons.
   - Always resolve tenant context via `TenantContextService` (`AsyncLocalStorage`) and access tenant collections via `BaseTenantRepository<T>` + Multi-Cluster `TenantConnectionManager`.
4. **Module Maintainability:**
   - Keep modules cohesive and preferably under **500 lines** where practical. Split large files into logical feature folders (`components/`, `hooks/`, `services/`, `schemas/`, `types/`, `utils/`, `index.ts`).

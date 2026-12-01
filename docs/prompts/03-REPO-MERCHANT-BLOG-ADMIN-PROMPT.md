# 03 — Build Prompt: Merchant Blog & Editorial Admin Panel (Separate Git Repository 2)

> **Target Repository:** Independent Git Repository `merchant-blog-admin` (Git-ignored in Main SaaS Turborepo under `external-apps/merchant-blog-admin` or standalone repo).
> **Backend Dependency:** Communicates **exclusively** with the Central NestJS API (`/api/v1/merchant/blog/*`, `/api/v1/merchant/*`, `/api/v1/auth/sso/*`) via versioned `@shopnix/api-client`. **Zero** direct MongoDB access.

---

## 1. Application Purpose & Architectural Rules
Build a refined, distraction-free, Anti-Slop **Editorial & Blog Publishing Admin Panel** in **Next.js App Router + React + TypeScript + Tailwind CSS 4 + shadcn/ui + Radix UI + TanStack Query** (inspired by Ghost, Linear, and Notion's editorial clarity).

### Non-Negotiable Rules
1. **Entitlement-Aware UI + Server Enforcement:** Hydrates `GET /api/v1/merchant/entitlements`. Enforces `entitlements.blog === true` and tracks `usage.blog_post_count / max_blog_posts` and `storage_bytes`. If `entitlements.blog === false`, renders an instant upgrade card to attach the Blog Module add-on.
2. **Unified Workspace Switcher in Header:**
   - Displays `[Blog Admin (Active)]` ⇄ `[Switch to Ecommerce Admin]` (via `POST /api/v1/auth/sso/handoff` with `target_app: 'ecommerce_admin'` if `entitlements.ecommerce === true`, otherwise shows Ecommerce Add-On Upgrade Drawer) + `[View Live Blog]`.
   - Renders persistent **Platform Staff Support Session Banner** with `[Return to SaaS Control Plane]` whenever accessed by a Platform Owner or Staff member via impersonation.
3. **Zero Unsanitized HTML / XSS Safety:** Structured JSON content blocks (`content_blocks`) + sanitized preview rendering; server-side HTML sanitization on save.
4. **Instant Blog Cache Refresh:** Publishing or editing an article automatically triggers the backend's Signed ISR Cache Invalidation Bus so Repo 4 (`tenant-blog-frontend`) reflects changes within seconds.

---

## 2. Required Modules & Pages

### A. Editorial Dashboard (`/`)
- Publishing KPIs: Total Published Articles, Drafts in Progress, Scheduled Queue, Total Article Reads (30d), Top Performing Posts, and Plan Post Quota Meter.
- Editorial Calendar / Upcoming Scheduled Publications timeline.

### B. Article & Content Management (`/posts`, `/posts/new`, `/posts/[id]/edit`)
- **Posts Directory:** Filter by status (`draft`, `scheduled`, `published`, `archived`), category, tag, author, and search.
- **Distraction-Free Rich Block Editor:**
  - Supports Headings, Paragraphs, Callouts, Code blocks with syntax highlighting, Quotes, Tables, Embedded Product Cards (for `ecommerce_and_blog` hybrid tenants to embed live store products inside blog articles!), and Direct Media Library image insertion.
  - Auto-calculated reading time (`reading_time_minutes`), autosave drafts, live article preview modal.
  - Publishing Controls: Publish immediately, Schedule future `scheduled_for` date/time, Unpublish to draft, or Archive.
- **Per-Article SEO Panel:** Custom `seo_title`, `seo_description`, URL `slug` editor, `og_image_url` picker, custom `canonical_url`, and live Google SERP + Social Card preview.

### C. Taxonomy, Authors & Static Pages (`/categories`, `/tags`, `/authors`, `/pages`)
- **Blog Categories & Tags:** Full CRUD with descriptions, sort ordering, and category SEO metadata.
- **Author Profiles:** Manage editorial authors, bios, avatars, and social links.
- **Static & Legal Pages:** Manage `/about`, `/contact`, `/privacy`, `/terms`, and custom landing pages with `noindex` toggle.

### D. Publication Theme, Media Library, Domains & Analytics (`/theme`, `/media`, `/domains`, `/navigation`, `/analytics`, `/team`, `/subscription`)
- **Editorial Theme & Layout Customizer:** Choose/switch Blog & Magazine templates from the Marketplace, configure typography pairings, colors, header/footer/sidebar navigation, and blog homepage layouts.
- **Media Library (AWS S3 / R2 / Cloudinary):** Direct pre-signed uploads with atomic tenant storage quota enforcement.
- **3-Tier Domain Manager:** Manage default `{slug}.shopnix.app` (subpath `/blog` or subdomain), purchase a custom domain inside Shopnix, or connect BYOD custom domain (`blog.brand.com` or `brand.com`).
- **Blog Analytics:** Page views, article performance ranking, top categories, referrer sources.
- **SSO Callback Route (`/sso/callback`):** Exchanges single-use `code` via `POST /api/v1/auth/sso/exchange`.
